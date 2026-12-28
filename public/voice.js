// Bilingual instruction text and speech (Web Speech API, no keys)
const TA = () => document.getElementById('lang').value === 'ta';
const EN_F = ['ground floor', 'first floor', 'second floor', 'third floor'];
const TA_TO = ['தரைத்தளத்திற்கு', 'முதல் மாடிக்கு', 'இரண்டாவது மாடிக்கு', 'மூன்றாவது மாடிக்கு'];
const TA_AT = ['தரைத்தளத்தை', 'முதல் மாடியை', 'இரண்டாவது மாடியை', 'மூன்றாவது மாடியை'];
const TURN = { en: { left: 'turn left', right: 'turn right', back: 'turn back' }, ta: { left: 'இடதுபுறம் திரும்புங்கள்', right: 'வலதுபுறம் திரும்புங்கள்', back: 'திரும்பிச் செல்லுங்கள்' } };
const cap = t => t[0].toUpperCase() + t.slice(1);
function phrase(s) {
  const ta = TA();
  if (s.code === 'arrive') return ta ? `நீங்கள் செல்ல வேண்டிய இடத்தை அடைந்துவிட்டீர்கள்: ${s.name}.` : `You have reached ${s.name}.`;
  if (s.code === 'ahead') return ta ? `${s.lift ? 'லிஃப்டை' : 'படிக்கட்டை'} நோக்கிச் செல்லுங்கள்.` : `Proceed towards the ${s.lift ? 'lift' : 'staircase'}.`;
  if (s.code === 'stairs') {
    if (ta) return `${s.lift ? 'லிஃப்ட் மூலம்' : 'படிக்கட்டு வழியாக'} ${TA_TO[s.toFloor] ?? s.toFloor + ' மாடிக்கு'} ${s.up ? 'ஏறிச்' : 'இறங்கிச்'} செல்லுங்கள்.` + (s.est ? ' படிக்கட்டு தொடங்கும் இடம் பதிவு செய்யப்படவில்லை; அறிவிப்புப் பலகைகளைப் பின்தொடருங்கள்.' : '');
    const lead = s.lift ? `Take the lift ${s.up ? 'up' : 'down'}` : s.again ? `Continue ${s.up ? 'upstairs' : 'downstairs'}` : `Take the stairs ${s.up ? 'up' : 'down'}`;
    return `${lead} to the ${EN_F[s.toFloor] ?? 'floor ' + s.toFloor}.` + (s.est ? ' The staircase entry is not surveyed yet, so follow the stair signs.' : '');
  }
  const walk = ta ? `${s.m} மீட்டர் நேராகச் செல்லுங்கள்.` : `Walk straight for ${s.m} metres.`;
  return s.code === 'go' ? walk : `${cap(TURN[ta ? 'ta' : 'en'][s.code])}. ${walk}`;
}
// spoken ahead of the next step
function soon(s, d) {
  const t = TURN[TA() ? 'ta' : 'en'][s.code];
  if (!t) return phrase(s.code === 'arrive' ? { code: 'go', m: d } : s);
  return TA() ? `${d} மீட்டரில், ${t}.` : `In ${d} metres, ${t}.`;
}
const MSG = {
  off: ['You are off the route. Finding a new one.', 'நீங்கள் பாதையிலிருந்து விலகிவிட்டீர்கள். புதிய பாதை தேடப்படுகிறது.'],
  updated: ['Route updated.', 'பாதை புதுப்பிக்கப்பட்டது.'],
  weak: ['GPS signal is weak. Use the next step button.', 'GPS சமிக்ஞை பலவீனமாக உள்ளது. அடுத்த படி பொத்தானைப் பயன்படுத்துங்கள்.']
};
const say = k => MSG[k][TA() ? 1 : 0];
const nextText = () => TA() ? 'அடுத்த படி' : 'Next step';
const confirmText = f => TA() ? `${TA_AT[f] ?? f} அடைந்துவிட்டேன்` : `I have reached the ${EN_F[f] ?? 'floor ' + f}`;
const synth = window.speechSynthesis;
function voiceFor(code) { return synth?.getVoices().find(v => v.lang.toLowerCase().startsWith(code)); }
function note(t) { const n = document.getElementById('voiceNote'); n.textContent = t; n.hidden = !t; }
function checkVoice() {
  if (!synth) return note('This browser cannot speak. Follow the text instructions.');
  note(TA() && synth.getVoices().length && !voiceFor('ta') ? 'No Tamil voice is installed on this device. Instructions are shown in Tamil text; add a Tamil voice in your phone or computer speech settings.' : '');
}
function speak(text) {
  if (!synth || !document.getElementById('voice').checked) return;
  const tamil = /[\u0B80-\u0BFF]/.test(text), v = voiceFor(tamil ? 'ta' : 'en');
  if (tamil && !v && synth.getVoices().length) return checkVoice(); // text stays on screen
  const u = new SpeechSynthesisUtterance(text);
  u.lang = tamil ? 'ta-IN' : 'en-IN'; if (v) u.voice = v;
  u.rate = +document.getElementById('rate').value;
  u.onerror = e => { if (!['canceled', 'interrupted'].includes(e.error)) note('Voice could not play. Tap "Repeat instruction" or follow the text.'); };
  synth.cancel(); synth.speak(u);
}
function initVoice(onChange) {
  const el = id => document.getElementById(id);
  for (const id of ['lang', 'rate', 'voice']) try {
    const v = localStorage.getItem('skasc-' + id); if (v !== null) id === 'voice' ? el(id).checked = v === 'true' : el(id).value = v;
  } catch {}
  const save = id => { try { localStorage.setItem('skasc-' + id, id === 'voice' ? el(id).checked : el(id).value); } catch {} };
  el('rateOut').value = (+el('rate').value).toFixed(1);
  el('rate').oninput = () => { el('rateOut').value = (+el('rate').value).toFixed(1); save('rate'); };
  el('voice').onchange = () => { save('voice'); if (!el('voice').checked) synth?.cancel(); };
  el('lang').onchange = () => { save('lang'); checkVoice(); onChange(); };
  if (synth) synth.onvoiceschanged = checkVoice;
  checkVoice();
}
