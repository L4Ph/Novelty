//! What was used last, up to a number of things.

use std::collections::VecDeque;

pub struct Recent<K, V> {
    kept: usize,
    items: VecDeque<(K, V)>,
}

impl<K: PartialEq, V: Clone> Recent<K, V> {
    pub const fn new(kept: usize) -> Self {
        Self {
            kept,
            items: VecDeque::new(),
        }
    }

    pub fn get(&mut self, key: &K) -> Option<V> {
        let at = self.items.iter().position(|(other, _)| other == key)?;
        let item = self.items.remove(at)?;
        let value = item.1.clone();
        self.items.push_front(item);
        Some(value)
    }

    pub fn put(&mut self, key: K, value: V) {
        self.forget(|other| *other == key);
        self.items.push_front((key, value));
        self.items.truncate(self.kept);
    }

    pub fn forget(&mut self, which: impl Fn(&K) -> bool) {
        self.items.retain(|(key, _)| !which(key));
    }
}

#[cfg(test)]
mod tests {
    use super::Recent;

    #[test]
    fn what_was_used_longest_ago_goes_first() {
        let mut recent = Recent::new(2);
        recent.put("a", 1);
        recent.put("b", 2);
        assert_eq!(recent.get(&"a"), Some(1));
        recent.put("c", 3);
        assert_eq!(
            [recent.get(&"a"), recent.get(&"b"), recent.get(&"c")],
            [Some(1), None, Some(3)]
        );
        recent.put("a", 4); // In its place, not beside it.
        assert_eq!([recent.get(&"a"), recent.get(&"c")], [Some(4), Some(3)]);
    }
}
