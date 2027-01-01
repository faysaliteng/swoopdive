'use strict';
/**
 * What floats on the screen, and when. The user chooses what is there while nothing goes on (`floats`: the bar, only a voice button, or nothing) and what is there beside a job (`beside`: the
 * box, only the button with a line of text, or nothing). Whatever goes away leaves a small button as its trace; only who wants nothing to float has none. A question, an error and what has buttons to answer is seen whole in every choice, and is gone again afterwards.
 *
 * free: windows of this desktop can be see-through and tell where the mouse is; without that there is no voice button, the bar takes its place
 */
const trace = (look, free = true) => look.floats !== 'none' && free; const gone = (look, free = true) => (trace(look, free) ? 'small' : 'none');
const rests = (look, free = true) => (look.floats === 'voice' && free ? 'voice' : 'bar');
const works = (look, free = true) => (look.beside === 'box' || (look.beside === 'text' && !free) ? 'box' : look.beside === 'text' || rests(look, free) === 'voice' ? 'voice' : gone(look, free));
/** The shape that is due now. A list of checked claims has to be read: beside the work it is always in the box. `quick`: a simple command needs no place beside it. `records`: what the user does is written down; that is never without its red sign, whatever they have chosen. */
const due = ({ look, free = true, facts = false, busy = false, quick = false, records = false }) => (records ? 'box' : facts ? (look.beside === 'none' ? gone(look, free) : 'box') : busy && !quick ? works(look, free) : rests(look, free));

const ASKS = new Set(['confirm', 'confirm_pill', 'your_turn', 'system_asks']);
/** Has this to be seen whole? 'job': a question in the middle of the work, until the work goes on. 'end': a question at its end, until it is answered. 'read': an error, for as long as it takes to read it. */
function whole(e) {
  if (e.card) return ''; // the card at the top of the screen shows it
  if (ASKS.has(e.kind)) return 'job';
  if (e.kind === 'ended' && e.tells) return e.tells === 'stays' ? 'end' : 'read'; // a job tells the user something: one that began by itself leaves it there until they have seen it
  if (e.kind === 'ended') return e.waits || e.question ? 'end' : ['done', 'stopped'].includes(e.status) ? '' : 'read';
  if (e.kind === 'schedule') return e.show ? 'end' : ''; if (e.kind === 'watch') return e.on && ['calls', 'over'].includes(e.phase) ? 'end' : ''; if (e.kind === 'standby') return e.on || e.report ? 'end' : '';
  return ((e.kind === 'voice' || e.kind === 'voice_did') && e.error) || (e.kind === 'mic_trouble' && e.on) ? 'read' : ''; // without a microphone it is deaf, and the button against that stands in the bar
}
/** The work goes on, so the question in the middle of it was answered. */
const goesOn = (e) => e.kind === 'resumed' || (e.kind === 'step' && !!(e.now || e.did));
module.exports = { trace, rests, works, due, whole, goesOn };
