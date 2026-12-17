"""Widen the word lists in src/bank/words/words.ts (run: python3 -I scripts/build-words-extra.py).

Adds every English word from wordfreq's frequency list (zipf >= 1.5, letters only) that a
dictionary lists (english-words: web2 lowercase entries and GCIDE), or that is a regular
inflection of one. Also writes COMMON: frequent words (zipf >= 2.5), used to stop autocorrect
from turning a real word into a nearby answer ("tear" is not "pear").
Needs: pip install wordfreq english-words
"""
import re, pathlib
from wordfreq import top_n_list, zipf_frequency
from english_words import get_english_words_set

path = pathlib.Path(__file__).resolve().parent.parent / 'src/bank/words/words.ts'
src = path.read_text()
web2 = get_english_words_set(['web2'], lower=False)
dict_ok = {w for w in web2 if w.islower()} | get_english_words_set(['gcide'], lower=True)

def known(w):
    if w in dict_ok: return True
    for suf, rep in (('s', ''), ('es', ''), ('ies', 'y'), ('ed', ''), ('ed', 'e'), ('ing', ''), ('ing', 'e'),
                     ('er', ''), ('ers', ''), ('est', ''), ('ly', ''), ('ness', ''), ('ists', 'ist'), ('ologies', 'ology')):
        if w.endswith(suf) and len(w) - len(suf) >= 3 and (w[: -len(suf)] + rep) in dict_ok: return True
    if re.search(r'(.)\1(ed|ing|er)$', w) and w[:-3 if w.endswith('ing') else -2][:-1] in dict_ok: return True
    return False

words = [w for w in top_n_list('en', 250000) if w.isalpha() and w.isascii() and len(w) >= 3]
words = [w for w in words if zipf_frequency(w, 'en') >= 1.5 and known(w)]
rules = {
    'DOUBLE': lambda w: re.search(r'(.)\1', w),
    'VOWELS2': lambda w: re.search(r'[aeiou]{2}', w),
    'X_AND_E': lambda w: 'x' in w and 'e' in w,
    'OLOGY': lambda w: w.endswith('ology') or w.endswith('ologies'),
}
for name, ok in rules.items():
    m = re.search(rf"export const {name} = '([^']*)'", src)
    have = set(m.group(1).split())
    allw = sorted(have | {w for w in words if ok(w)})
    src = src.replace(m.group(0), f"export const {name} = '{' '.join(allw)}'")
    print(name, len(have), '->', len(allw))

common = sorted({w for w in top_n_list('en', 250000) if w.isalpha() and w.isascii() and len(w) >= 3 and zipf_frequency(w, 'en') >= 2.5 and known(w)})
block = f"/** Frequent English words: autocorrect never turns one of these into a different answer. */\nexport const COMMON = '{' '.join(common)}';\n"
if 'export const COMMON' in src:
    src = re.sub(r"/\*\* Frequent English words.*?\nexport const COMMON = '[^']*';\n", lambda _: block, src, flags=re.S)
else:
    src = src.rstrip('\n') + '\n' + block
src = src.replace('// Space-separated', '// Widened by scripts/build-words-extra.py from wordfreq (Apache-2.0 / CC-BY-SA data) checked against\n// english-words dictionaries (web2, GCIDE).\n// Space-separated', 1) if 'build-words-extra' not in src else src
path.write_text(src)
print('COMMON', len(common))
