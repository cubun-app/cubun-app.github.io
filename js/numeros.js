// El dictado escribe «5», «$20» o «I am» donde tú dijiste «five», «twenty dollars» o «I'm»: para comparar, todo se lleva a la misma forma.
const UNO = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const DIEZ = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const ORDINAL = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
function enLetras(n) {
  if (n < 20) return [UNO[n]];
  if (n < 100) return [DIEZ[Math.floor(n / 10)], ...(n % 10 ? [UNO[n % 10]] : [])];
  const [base, nombre] = n < 1000 ? [100, 'hundred'] : [1000, 'thousand'];
  return [...enLetras(Math.floor(n / base)), nombre, ...(n % base ? enLetras(n % base) : [])];
}
const ordinal = (n) => { const p = enLetras(n), u = p.pop(); return [...p, ORDINAL[u] ?? (u.endsWith('y') ? `${u.slice(0, -1)}ieth` : `${u}th`)]; };
const LARGAS = { "won't": 'will not', "can't": 'can not', cannot: 'can not', "let's": 'let us', gonna: 'going to', wanna: 'want to', "shan't": 'shall not', ok: 'okay' };
const FINAL = { "n't": 'not', "'m": 'am', "'re": 'are', "'ve": 'have', "'ll": 'will', "'d": 'would' };
const limpio = (texto) => String(texto ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2018\u2019]/g, "'")
  .replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/\$ ?(\d+)/g, (m, n) => `${n} dollar${n === '1' ? '' : 's'}`).replace(/%/g, ' percent ').replace(/\bwi[- ]fi\b/g, 'wifi')
  .replace(/\bhalf past ([a-z]+|\d+)/g, '$1 thirty').replace(/(\d):00\b/g, "$1 o'clock").replace(/\ban? (hundred|thousand)\b/g, 'one $1').replace(/\bhundred and\b/g, 'hundred')
  .replace(/'s (?=(?:never |already |just |always )?(?:been|got|gone|had|done|seen|lived|worked)\b)/g, ' has ');
/** Lista de palabras sin contracciones, tildes ni cifras. Las cifras de más de seis dígitos quedan como están. */
export const canon = (texto) => (limpio(texto).match(/\d+(?:st|nd|rd|th)\b|\d+|[a-z]+(?:'[a-z]+)*/g) ?? []).flatMap((w) => {
  if (/^\d{1,6}$/.test(w)) return enLetras(+w);
  if (/^\d{1,6}\D/.test(w)) return ordinal(parseInt(w, 10));
  if (LARGAS[w]) return LARGAS[w].split(' ');
  if (/^(it|he|she|that|there|what|where|who|how|here|everything|everyone|everybody|something|nothing|someone|nobody|name)'s$/.test(w)) return [w.slice(0, -2), 'is'];
  const f = Object.keys(FINAL).find((x) => w.endsWith(x) && w.length > x.length);
  return f ? [w.slice(0, -f.length), FINAL[f]] : [w];
});
