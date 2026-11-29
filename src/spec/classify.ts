type Classified = [string, string];

export function classify(label: string): Classified {
  if (/^P1 /.test(label)) return ['P1', 'generate'];
  if (label === 'P2 fact gate') return ['P2', 'gate'];
  if (/^P2 /.test(label)) return ['P2', 'generate'];
  if (/^P3 gate/.test(label)) return ['P3', 'gate'];
  if (/^P3 /.test(label)) return ['P3', 'generate'];
  if (/^P4 /.test(label)) return ['P4', 'generate'];
  if (/^P5 /.test(label)) return ['P5', 'generate'];
  if (/^P6 claim gate/.test(label)) return ['P6', 'gate'];
  if (/^P6 /.test(label)) return ['P6', 'generate'];
  if (/^P7/.test(label)) return ['P7', 'generate'];
  if (/^P8¾ deck outline generation/.test(label)) return ['P8q', 'generate'];
  if (/^P8¾/.test(label)) return ['P8q', 'review'];
  if (/^P8 (minute plan generation)/.test(label)) return ['P8', 'generate'];
  if (/^P8 /.test(label)) return ['P8', 'review'];
  if (/^P9 title \+ abstract/.test(label)) return ['P9', 'generate'];
  if (/^P9 /.test(label)) return ['P9', 'review'];
  if (/^P10 review/.test(label)) return ['P10', 'review'];
  if (/^Post-delivery retro/.test(label)) return ['P10', 'retro'];
  if (/^Slice (arc guard|persona|exercise|deck|premortem)/.test(label)) return ['P10', 'review'];
  if (/^Slice /.test(label)) return ['P7', 'generate'];
  if (/^Evidence .*(check|verifier|lens)/.test(label)) return ['P7', 'review'];
  if (/^Evidence /.test(label)) return ['P7', 'generate'];
  return ['P7', 'generate'];
}
