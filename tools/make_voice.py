"""Makes the teacher voice for Bird Words (one sound file per word, per
sentence, and some cheering lines), using Microsoft's natural voices.

Needs:  python -m pip install edge-tts   (and the internet, just while it runs)
Run:    python tools/make_voice.py

It reads the sentences from src/bird.js, so after adding a sentence there,
run this again. Writes assets/voice/... and assets/voice/voice.json (which
the game reads), and adds the files to sw.js so they work offline.
"""
import asyncio, json, os, re, shutil
import edge_tts

VOICE = 'en-US-AvaNeural'   # "expressive, caring, friendly"
WORD = dict(rate='+0%', pitch='+10Hz')      # single words: quick, so popped words flow together
TALK = dict(rate='-8%', pitch='+12Hz')      # the teacher talking: bright and bouncy
SENTENCE = dict(rate='-5%', pitch='+8Hz')   # reading the sentence: smooth, a touch slow
# Words tapped at the end: her own natural pitch (shifting it makes single
# words sound robotic), a little slow, said calmly like reading a word card.
SAY = dict(rate='-8%', pitch='+0Hz')

# Things the teacher says. Each has a few ways of saying it (picked at random).
PHRASES = {
    # The order of a level:
    #   momma -> (she reads the sentence) -> tapfly -> pop the sentence -> again -> pop it again -> yay ->
    #   (bird lands in the tree) -> greatjob + the sentence -> continue (tap each word)
    'momma': [
        "Help Momma Bird feed her babies!",
    ],
    'tapfly': [
        "Tap the screen to fly!",
    ],
    'again': [
        "Let's do it again!",
    ],
    'yay': [
        "Yay! Good job!",
    ],
    'greatjob': [
        "Great job!",
    ],
    'newbird': [
        "Wow! You won a new bird!",
    ],
    'continue': [
        "Tap each word to continue!",
    ],
    # Oops lines.
    'ground': [
        "Uh oh! You bumped the ground. Back to the nest!",
        "Oops! Keep tapping to fly. Back to the nest, let's try again!",
    ],
}

# Small words sound odd shouted, so they get a full stop instead of "!".
CALM = {'the', 'a', 'i', 'my', 'we', 'to', 'is', 'can', 'see', 'like', 'goes'}

ROOT = os.path.join(os.path.dirname(__file__), '..')
OUT = os.path.join(ROOT, 'assets', 'voice')


def sentences():
    src = open(os.path.join(ROOT, 'src', 'bird.js'), encoding='utf-8').read()
    block = re.search(r'const SENTENCES = \[(.*?)\];', src, re.S).group(1)
    return re.findall(r"'([^']+)'", block)


def clean(word):
    return re.sub(r'[^A-Za-z\']', '', word).lower()


async def save(text, path, prosody, timings=False):
    """Saves text spoken as an mp3. With timings, returns when each word starts (seconds)."""
    comm = edge_tts.Communicate(text, VOICE, boundary='WordBoundary', **prosody)
    starts = []
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'wb') as f:
        async for chunk in comm.stream():
            if chunk['type'] == 'audio':
                f.write(chunk['data'])
            elif chunk['type'] == 'WordBoundary':
                starts.append(round(chunk['offset'] / 1e7, 3))  # 100-nanosecond ticks -> seconds
    return starts


async def main():
    data = {'voice': VOICE, 'words': {}, 'say': {}, 'sentences': {}, 'phrases': {}}
    files = []
    shutil.rmtree(OUT, ignore_errors=True)  # start fresh (no old clips left behind)

    # Several clips at once (much faster with lots of words).
    gate = asyncio.Semaphore(6)

    async def one_word(w):
        async with gate:
            await save(w + ('.' if w in CALM else '!'), os.path.join(OUT, f'words/{w}.mp3'), WORD)
            await save(w.capitalize() + '.', os.path.join(OUT, f'say/{w}.mp3'), SAY)
        print('word', w)

    words = sorted({clean(w) for s in sentences() for w in s.split()})
    await asyncio.gather(*(one_word(w) for w in words))
    for w in words:
        data['words'][w] = f'words/{w}.mp3'
        data['say'][w] = f'say/{w}.mp3'
        files += [f'words/{w}.mp3', f'say/{w}.mp3']

    for i, s in enumerate(sentences()):
        rel = f'sentences/{i + 1:03d}.mp3'
        text = s[:-1] + '!' if s.endswith('.') else s  # a cheerful "!" (questions keep their "?")
        starts = await save(text, os.path.join(OUT, rel), SENTENCE, timings=True)
        data['sentences'][s] = {'file': rel, 'starts': starts}
        files.append(rel)
        print('sentence', s, starts)

    for key, lines in PHRASES.items():
        data['phrases'][key] = []
        for i, line in enumerate(lines):
            rel = f'phrases/{key}{i + 1}.mp3'
            await save(line, os.path.join(OUT, rel), TALK)
            data['phrases'][key].append(rel)
            files.append(rel)
            print('phrase', key, i + 1)

    with open(os.path.join(OUT, 'voice.json'), 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=1)

    # Offline: list the files in sw.js, between the VOICE markers.
    sw_path = os.path.join(ROOT, 'sw.js')
    sw = open(sw_path, encoding='utf-8').read()
    listing = ''.join(f"  'assets/voice/{p}',\n" for p in ['voice.json'] + files)
    sw = re.sub(r'(  // VOICE START\n).*?(  // VOICE END\n)', lambda m: m.group(1) + listing + m.group(2), sw, flags=re.S)
    open(sw_path, 'w', encoding='utf-8').write(sw)
    print(f'done: {len(files)} clips')


asyncio.run(main())
