'use strict';
/** What can be said without asking an AI, by subject: [the words, what happens, which part of the app understands them]. The page “Commands” and the website show it, and a test says every line to the app, so that nothing stands here that does not work. */
const GROUPS = [
  ['Call it and stop it', [
    ['Hey SwoopDive', 'It listens. With a name of your own, that name.', 'name'], ['stop', 'It lets go of the mouse at once.', 'stop'], ['wait', 'The job rests.', 'pause'], ['go on', 'The job goes on.', 'goon'],
  ]],
  ['Scroll', [
    ['scroll down', 'One step. Also “up”, “a bit” and “a lot”.', 'quick'], ['page down', 'One whole page.', 'quick'], ['go to the top', 'To the beginning of the page. Also “go to the bottom”.', 'quick'],
    ['start scrolling down', 'It scrolls by itself until you say “stop scrolling”.', 'onward'], ['scroll down slowly', 'By itself, slowly.', 'onward'], ['faster', 'While it scrolls by itself. Also “slower”, “scroll up” and “scroll down”.', 'pace'], ['stop scrolling', 'It stops.', 'stop'],
  ]],
  ['Write by voice', [
    ['start dictation', 'It writes down everything you say, where your cursor is. A pause ends nothing.', 'onward'], ['new line', 'While it writes. Also “new paragraph”.', 'piece'], ['scratch that', 'While it writes: the last piece goes away again.', 'piece'], ['stop dictating', 'It stops writing.', 'stop'],
    ['type “See you at eight”', 'Only this one text.', 'quick'], ['select all', '', 'quick'], ['copy', '', 'quick'], ['paste', '', 'quick'], ['cut', '', 'quick'], ['undo', '', 'quick'], ['redo', '', 'quick'], ['save', '', 'quick'], ['press enter', 'Any key, also with others: “press command shift 4”.', 'quick'],
  ]],
  ['Apps, windows and pages', [
    ['open Calculator', 'Any app on your computer.', 'quick'], ['open wikipedia.org', 'Any address.', 'quick'], ['search for “train times”', 'In your browser.', 'quick'], ['click Settings', 'Any button or link, by its name.', 'quick'], ['new tab', '', 'quick'], ['close tab', '', 'quick'], ['next tab', 'Also “previous tab”.', 'quick'], ['reopen the last tab', '', 'quick'],
    ['go back', 'Also “go forward”.', 'quick'], ['reload', '', 'quick'], ['zoom in', 'Also “zoom out” and “reset zoom”.', 'quick'], ['new window', '', 'quick'], ['close window', '', 'quick'], ['minimize', '', 'quick'], ['full screen', '', 'quick'],
  ]],
  ['Sound and music', [['louder', '', 'quick'], ['quieter', '', 'quick'], ['mute', '', 'quick'], ['pause the music', '', 'quick'], ['next song', 'Also “previous song”.', 'quick']]],
  ['It reads and talks', [
    ['read this aloud', 'It reads what you mean, also when its voice is off. An AI looks for the text.', 'aloud'], ['only read aloud when I ask', 'It stays quiet otherwise.', 'set'], ['talk back to me', 'It says all its answers aloud.', 'set'], ['be quiet', 'Its answers are only written.', 'set'],
    ['talk slower', 'Also “talk faster”.', 'set'], ['use a female voice', 'Also “male”, “deep”, “warm” or “another”.', 'set'], ['speak Spanish', 'Any language it knows.', 'set'], ['listen in Hindi', 'The language it expects from you.', 'set'],
  ]],
  ['Change it', [
    ['your name is Kiri', 'From then on it listens for “Hey Kiri”.', 'set'], ['work faster from now on', 'It thinks less. Also “work more carefully from now on”.', 'set'], ['think harder from now on', 'Also “think less from now on”.', 'set'], ['move the mouse slower', 'Also “faster”.', 'set'], ['always ask before you send', 'Also “don’t ask before you send”.', 'set'],
    ['use the night theme', 'Also ocean, light, forest, sunset and contrast.', 'set'], ['make the bar smaller', 'Also “bigger” and “more transparent”.', 'set'], ['keep the computer awake', '', 'set'], ['open your settings', '', 'set'],
  ]],
  ['Your own commands', [['when I say movie time, open YouTube', 'From then on “movie time” does it.', 'own'], ['forget the command movie time', 'It is gone.', 'own']]],
];
module.exports = { GROUPS };
