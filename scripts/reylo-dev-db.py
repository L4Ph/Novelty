#!/usr/bin/env python3
"""Creates ext/novelty-native/reylo/dev.db from reylo/schema.sql for Reylo's compile-time type inference."""
import pathlib, sqlite3, sys

root = pathlib.Path(__file__).resolve().parent.parent
crate = root / "ext" / "novelty-native"
schema = (crate / "reylo" / "schema.sql").read_text()
db = crate / "reylo" / "dev.db"
if db.exists():
    db.unlink()
conn = sqlite3.connect(db)
conn.executescript(schema)
conn.execute("PRAGMA user_version = 20")
conn.commit()
conn.close()
print(f"created {db.relative_to(root)}")
