export const meta = {
    name: 'session-design-method',
    description: 'Session Design Method v2: iterative 3-loop conference-session design with feedback-edge routing back to the phase a finding actually implicates',
    whenToUse: 'Designing or auditing a conference-talk/workshop proposal end to end — from speaker-fit and why-now through personas, single claim, title/abstract, and simulated persona review, with real re-runs when validation finds something. Not for a quick CFP draft (use /cfp for that).',
    phases: [
        { title: 'Positioning', detail: 'P1 forensics, P2 CfP mining (fact-gated), P3 why-now + differentiation (gated)' },
        { title: 'Design', detail: 'P4 personas/exit-state, P5 pre-mortem, P6 single claim (gated), P7 load-bearing + coherence, conditional P7½/P8' },
        { title: 'Validation', detail: 'P9 title/abstract (generated or audited), P10 simulated persona review' },
        { title: 'Evidence mining', detail: 'Spec 14, slice mode only, opt-in: source expansion, discover or verify lenses, two-step verification, report as data' },
        { title: 'Revision', detail: 'Findings that route back re-run the implicated phase and everything downstream, once' },
        { title: 'Synthesis', detail: 'Gate-status report + manual next steps (P0 check, P11, out-of-scope P2b)' },
        { title: 'Post-delivery retro', detail: 'Post-event retrospective comparing real delivery against pre-delivery predictions (spec 10)' },
    ],
};
