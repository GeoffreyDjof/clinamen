import { Plate, slot } from './feuille.mjs';
import { TEST } from './appuis.mjs';
import { testPlan } from './protocole.mjs';

// Exploratory receiver-side transposition: change what C hears of ONE gesture,
// never the metal on which C replies. The two substitutes cost the same ticket.
// This diagnostic removes the direct effect of the sender on the output metric.
export function permuter(seed, source, receiver) {
  let turns = 0,
    changed = [0, 0],
    benefit = [0, 0],
    encountered = new Set();
  const twin = (p, c) => {
    const copy = new Plate(c);
    copy.q.set(p.q);
    copy.u.set(p.u);
    return copy;
  };
  for (const clamp of TEST) {
    const p = new Plate(clamp),
      a = source.clone(),
      c = receiver.clone();
    for (const s of testPlan(seed, clamp, 15)) {
      const ticket = a.motor(),
        site = Math.floor(ticket / 3),
        kind = ticket % 3;
      encountered.add(ticket);
      const others = [1, 2].map((shift) => {
        const q = twin(p, clamp),
          ear = c.clone(true);
        ear.observe(slot(q, ((site + shift) % 3) * 3 + kind, s.la, s.na, null, false));
        return ear.motor();
      });
      const original = slot(p, ticket, s.la, s.na, null, false);
      a.observe(original);
      c.observe(original);
      const answer = c.motor(),
        alternativePower = others.map((id, j) => {
          changed[j] += Number(id !== answer);
          return slot(twin(p, clamp), id, s.lb, s.nb, null, false).heard;
        });
      const z = slot(p, answer, s.lb, s.nb, null, false);
      a.observe(z);
      c.observe(z);
      turns++;
      alternativePower.forEach((v, j) => (benefit[j] += ((z.heard - v) * s.lb) / 1000));
    }
  }
  return {
    turns,
    distinctSourceTickets: [...encountered].sort(),
    changed,
    actualMinusSubstituted: benefit.map((v) => Number((v / turns).toFixed(7))),
  };
}
