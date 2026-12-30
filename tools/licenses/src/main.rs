//! Writes `assets/licenses.json`, what the licenses page shows: the software in the Android
//! package, and the license texts each part comes with.
//!
//! It reads the workspace `nsh package --target android` writes, so package once before.

// shortcut: Android's crates only; add the iOS targets when the app ships there.

mod text;

use std::collections::BTreeSet;
use std::error::Error;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::{env, fs};
use text::{json_string, reflow};

type Result<T> = std::result::Result<T, Box<dyn Error>>;

const TARGETS: [&str; 3] = [
    "aarch64-linux-android",
    "armv7-linux-androideabi",
    "x86_64-linux-android",
];
/// The parts of its runtime `nsh package` compiles for this app; it leaves out what is not used.
const FEATURES: &str = "js,svg,updater";

/// A line of `cargo tree --format {p}|{l}|{r}`.
#[derive(Debug, PartialEq, Eq, PartialOrd, Ord)]
struct Package {
    name: String,
    version: String,
    license: String,
    /// `owner/name` on GitHub.
    repository: String,
    /// Where it is, when Cargo took it from a directory and not from its registry.
    path: Option<PathBuf>,
}

impl Package {
    fn parse(line: &str) -> Option<Self> {
        let mut fields = line.trim_end_matches(" (*)").split('|');
        let mut package = fields.next()?.split(' ');
        let license = fields.next()?.replace('/', " OR ");
        let repository = fields.next()?.trim_start_matches("https://github.com/");
        Some(Self {
            name: package.next()?.to_owned(),
            version: package.next()?.trim_start_matches('v').to_owned(),
            license: license.split_whitespace().collect::<Vec<_>>().join(" "),
            repository: repository
                .split('/')
                .take(2)
                .collect::<Vec<_>>()
                .join("/")
                .trim_end_matches(".git")
                .to_owned(),
            path: package
                .next()
                .filter(|path| path.starts_with("(/"))
                .map(|path| path.trim_matches(['(', ')']).into()),
        })
    }

    /// One of the app's own crates. `nsh add` keeps those of others in directories too.
    fn own(&self) -> bool {
        self.path
            .as_ref()
            .is_some_and(|path| !path.to_string_lossy().contains("/.nsh/nshms/"))
    }
}

fn linked(root: &Path) -> Result<BTreeSet<Package>> {
    let mut packages = BTreeSet::new();
    for target in TARGETS {
        let output = Command::new("cargo")
            .args(["tree", "--edges", "normal,no-proc-macro"])
            .args(["--prefix", "none", "--format", "{p}|{l}|{r}"])
            .args(["--no-default-features", "--features", FEATURES])
            .args(["--target", target, "--manifest-path"])
            .arg(root.join(".nsh/rust/android/Cargo.toml"))
            .output()?;
        if !output.status.success() {
            return Err(String::from_utf8_lossy(&output.stderr).into());
        }
        packages.extend(
            String::from_utf8(output.stdout)?
                .lines()
                .filter_map(Package::parse),
        );
    }
    Ok(packages)
}

/// Fails when a crate was compiled that is not in `packages`: the app has come to use more of
/// the runtime than `FEATURES` says.
fn check_compiled(root: &Path, packages: &BTreeSet<Package>) -> Result<()> {
    let names: BTreeSet<&str> = packages.iter().map(|p| p.name.as_str()).collect();
    for target in TARGETS {
        let Ok(built) = fs::read_dir(root.join("target").join(target).join("runner/build")) else {
            continue;
        };
        for entry in built {
            let name = entry?.file_name().to_string_lossy().into_owned();
            // The app's own have changed their names, and so has the one NSH puts around them: old
            // ones may lie there.
            let own = ["nsh-app-", "novelty-"]
                .iter()
                .any(|own| name.starts_with(own));
            if !own && !names.contains(name.as_str()) {
                return Err(format!("{name} is compiled for {target}: add its feature").into());
            }
        }
    }
    Ok(())
}

/// Whether a file or directory is no part of what ships.
fn is_aside(name: &str) -> bool {
    ["test", "tests", "benches", "examples"]
        .iter()
        .any(|aside| name.ends_with(aside))
}

fn is_license(name: &str) -> bool {
    let name = name.to_lowercase();
    let source = Path::new(&name)
        .extension()
        .is_some_and(|extension| ["rs", "c", "h"].iter().any(|it| extension == *it));
    !source
        && [
            "license",
            "licence",
            "copying",
            "copyright",
            "notice",
            "patents",
        ]
        .iter()
        .any(|word| name.contains(word))
}

fn license_files(dir: &Path, found: &mut Vec<PathBuf>) -> Result<()> {
    for entry in fs::read_dir(dir)? {
        let entry = entry?;
        let name = entry.file_name().to_string_lossy().into_owned();
        if entry.file_type()?.is_dir() {
            if !is_aside(&name) {
                license_files(&entry.path(), found)?;
            }
        } else if is_license(&name) {
            found.push(entry.path());
        }
    }
    Ok(())
}

/// The texts in the crate or, when it has none, its repository's from `texts/`.
fn texts_of(package: &Package, sources: &[PathBuf], kept: &Path) -> Result<Vec<String>> {
    let dir = format!("{}-{}", package.name, package.version);
    let dir = package
        .path
        .clone()
        .or_else(|| {
            sources
                .iter()
                .map(|source| source.join(&dir))
                .find(|dir| dir.is_dir())
        })
        .ok_or_else(|| format!("{dir} is not in Cargo's registry"))?;
    let mut files = Vec::new();
    license_files(&dir, &mut files)?;
    files.sort();
    let named = |file: &PathBuf, word: &str| {
        file.file_name()
            .is_some_and(|name| name.to_string_lossy().to_lowercase().contains(word))
    };
    // Of "MIT OR Apache-2.0" the app takes MIT.
    if package.license.contains(" OR ") && files.iter().any(|file| named(file, "mit")) {
        files.retain(|file| !named(file, "apache"));
    }
    let mut texts = Vec::new();
    for file in files {
        let text = reflow(&String::from_utf8_lossy(&fs::read(file)?));
        // zstd comes under BSD or, as the other choice, the GPL.
        if !text.starts_with("GNU GENERAL PUBLIC LICENSE") {
            texts.push(text);
        }
    }
    if texts.is_empty() {
        let file = kept.join(format!("{}.txt", package.repository));
        let text = fs::read_to_string(&file).map_err(|e| {
            format!(
                "{} has no license text: {}: {e}",
                package.name,
                file.display()
            )
        })?;
        texts.push(reflow(&text));
    }
    Ok(texts)
}

#[derive(Default)]
struct Page {
    entries: Vec<(String, String, BTreeSet<usize>)>,
    texts: Vec<String>,
}

impl Page {
    /// Versions of one crate are one entry, and a text many crates share is kept once.
    fn add(&mut self, name: &str, license: &str, texts: Vec<String>) {
        let indexes = texts.into_iter().map(|text| {
            self.texts
                .iter()
                .position(|it| *it == text)
                .unwrap_or_else(|| {
                    self.texts.push(text);
                    self.texts.len() - 1
                })
        });
        let indexes: BTreeSet<usize> = indexes.collect();
        match self.entries.iter_mut().find(|entry| entry.0 == name) {
            Some(entry) => entry.2.extend(indexes),
            None => self
                .entries
                .push((name.to_owned(), license.to_owned(), indexes)),
        }
    }

    fn json(&self) -> String {
        let entries: Vec<String> = self
            .entries
            .iter()
            .map(|(name, license, texts)| {
                format!(
                    "{{\"name\":{},\"license\":{},\"texts\":{texts:?}}}",
                    json_string(name),
                    json_string(license),
                    texts = texts.iter().collect::<Vec<_>>(),
                )
            })
            .collect();
        let texts: Vec<String> = self.texts.iter().map(|text| json_string(text)).collect();
        format!(
            "{{\"entries\":[\n{}\n],\"texts\":[\n{}\n]}}\n",
            entries.join(",\n"),
            texts.join(",\n")
        )
    }
}

fn main() -> Result<()> {
    let here = Path::new(env!("CARGO_MANIFEST_DIR"));
    let root = here.join("../..");
    let kept = here.join("texts");
    let read = |path: PathBuf| fs::read_to_string(path).map(|text| vec![reflow(&text)]);

    let mut page = Page::default();
    page.add(
        "IBM Plex Sans JP・源暎こぶり明朝",
        "OFL-1.1",
        read(root.join("assets/fonts/OFL.txt"))?,
    );
    page.add(
        "Rust",
        "MIT OR Apache-2.0",
        read(kept.join("rust-lang/rust.txt"))?,
    );

    let packages = linked(&root)?;
    check_compiled(&root, &packages)?;
    let home = env::var("CARGO_HOME").or_else(|_| env::var("HOME").map(|it| it + "/.cargo"))?;
    let sources = fs::read_dir(Path::new(&home).join("registry/src"))?
        .map(|entry| Ok(entry?.path()))
        .collect::<Result<Vec<_>>>()?;
    for package in packages.iter().filter(|package| !package.own()) {
        let texts = texts_of(package, &sources, &kept)?;
        page.add(&package.name, &package.license, texts);
    }

    fs::write(root.join("assets/licenses.json"), page.json())?;
    println!("{} entries, {} texts", page.entries.len(), page.texts.len());
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_line_of_the_tree_is_a_package() {
        let package =
            Package::parse("mac v0.1.1|MIT/Apache-2.0|https://github.com/reem/rust-mac.git (*)");
        let package = package.expect("a package");
        assert_eq!(
            (package.name.as_str(), package.version.as_str()),
            ("mac", "0.1.1")
        );
        assert_eq!(package.license, "MIT OR Apache-2.0");
        assert_eq!(package.repository, "reem/rust-mac");
        assert!(!package.own());
        let own = |line| Package::parse(line).is_some_and(|package| package.own());
        assert!(own("novelty-db v0.1.0 (/src/novelty-db)||"));
        assert!(!own(
            "nsh-icon v0.2.6 (/home/me/.nsh/nshms/nsh-icon/0.2.6)|Apache-2.0|"
        ));
    }

    #[test]
    fn a_shared_text_is_kept_once_and_versions_are_one_entry() {
        let mut page = Page::default();
        page.add("a", "MIT", vec!["one".to_owned()]);
        page.add("a", "MIT", vec!["two".to_owned()]);
        page.add("b", "MIT", vec!["one".to_owned()]);
        assert_eq!(
            page.json(),
            "{\"entries\":[\n{\"name\":\"a\",\"license\":\"MIT\",\"texts\":[0, 1]},\n\
             {\"name\":\"b\",\"license\":\"MIT\",\"texts\":[0]}\n],\"texts\":[\n\"one\",\n\"two\"\n]}\n"
        );
    }

    #[test]
    fn license_files_are_told_from_code_and_tests() {
        assert_eq!(
            ["LICENSE-MIT", "UNLICENSE", "COPYING", "katex.LICENSE.txt"].map(is_license),
            [true; 4]
        );
        assert_eq!(["license.rs", "README.md"].map(is_license), [false; 2]);
        assert_eq!(["tests", "html5lib-tests"].map(is_aside), [true; 2]);
    }
}
