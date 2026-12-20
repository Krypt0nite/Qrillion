/**
 * Particle physics reference set.
 *
 * Provenance: Particle Data Group, "Review of Particle Physics" (pdg.lbl.gov)
 * for the Standard Model content, hadron listings and quantum numbers.
 * Quasiparticle and hypothetical entries are tagged so prompts can include or
 * exclude them by explicit rule — a quasiparticle is an emergent excitation,
 * not a particle in the PDG sense, and the two must never be mixed silently.
 */

export type ParticleKind =
  | 'quark' | 'lepton' | 'gauge boson' | 'scalar boson'
  | 'baryon' | 'meson' | 'quasiparticle' | 'hypothetical';

export interface Particle {
  name: string;
  kind: ParticleKind;
  /** true for the 17 fundamental Standard Model particles. */
  elementary: boolean;
  /** 'fermion' | 'boson' — by spin statistics. */
  statistics: 'fermion' | 'boson';
  /** Spin in units of hbar. */
  spin: number;
  /** Electric charge in units of e. */
  charge: number;
  /** Confirmed by experiment. */
  observed: boolean;
  aliases: string[];
  description: string;
}

const P = (
  name: string, kind: ParticleKind, statistics: 'fermion' | 'boson',
  spin: number, charge: number, observed: boolean,
  aliases: string[], description: string,
): Particle => ({
  name, kind, statistics, spin, charge, observed, aliases, description,
  elementary: kind === 'quark' || kind === 'lepton'
    || kind === 'gauge boson' || kind === 'scalar boson',
});

export const PARTICLES: Particle[] = [
  // ---- quarks (6) ----
  P('Up quark', 'quark', 'fermion', 0.5, 2 / 3, true, ['up', 'u quark'],
    'First-generation quark, charge +2/3. Two up quarks and one down quark form a proton.'),
  P('Down quark', 'quark', 'fermion', 0.5, -1 / 3, true, ['down', 'd quark'],
    'First-generation quark, charge -1/3. One up and two down quarks form a neutron.'),
  P('Charm quark', 'quark', 'fermion', 0.5, 2 / 3, true, ['charm', 'c quark'],
    'Second-generation quark, discovered via the J/psi meson in the 1974 "November Revolution".'),
  P('Strange quark', 'quark', 'fermion', 0.5, -1 / 3, true, ['strange', 's quark'],
    'Second-generation quark carrying strangeness; constituent of kaons and hyperons.'),
  P('Top quark', 'quark', 'fermion', 0.5, 2 / 3, true, ['top', 't quark', 'truth quark'],
    'Heaviest known elementary particle (~173 GeV); decays before it can hadronise.'),
  P('Bottom quark', 'quark', 'fermion', 0.5, -1 / 3, true, ['bottom', 'b quark', 'beauty quark'],
    'Third-generation quark; b-tagging of its displaced decay vertices is central to collider physics.'),

  // ---- leptons (6) ----
  P('Electron', 'lepton', 'fermion', 0.5, -1, true, ['e-', 'negatron'],
    'Lightest charged lepton; carrier of electric current and the basis of chemical bonding.'),
  P('Muon', 'lepton', 'fermion', 0.5, -1, true, ['mu lepton', 'mu meson'],
    'Second-generation charged lepton, ~207 times the electron mass, mean lifetime 2.2 microseconds.'),
  P('Tau', 'lepton', 'fermion', 0.5, -1, true, ['tau lepton', 'tauon'],
    'Heaviest charged lepton; massive enough to decay into hadrons.'),
  P('Electron neutrino', 'lepton', 'fermion', 0.5, 0, true, ['nu e'],
    'Neutral lepton produced in beta decay; postulated by Pauli in 1930 to rescue energy conservation.'),
  P('Muon neutrino', 'lepton', 'fermion', 0.5, 0, true, ['nu mu'],
    'Second-generation neutrino, distinguished from the electron neutrino at Brookhaven in 1962.'),
  P('Tau neutrino', 'lepton', 'fermion', 0.5, 0, true, ['nu tau'],
    'Third-generation neutrino, directly observed only in 2000 by the DONUT experiment at Fermilab.'),

  // ---- gauge + scalar bosons (5) ----
  P('Photon', 'gauge boson', 'boson', 1, 0, true, ['gamma', 'light quantum'],
    'Massless mediator of electromagnetism; quantum of the electromagnetic field.'),
  P('Gluon', 'gauge boson', 'boson', 1, 0, true, [],
    'Mediator of the strong force. Carries colour charge itself, which is why the strong force confines.'),
  P('W boson', 'gauge boson', 'boson', 1, 1, true, ['w+', 'w-', 'w particle'],
    'Charged mediator of the weak interaction; responsible for flavour-changing beta decay.'),
  P('Z boson', 'gauge boson', 'boson', 1, 0, true, ['z0', 'z particle'],
    'Neutral mediator of the weak interaction, discovered at CERN in 1983 alongside the W.'),
  P('Higgs boson', 'scalar boson', 'boson', 0, 0, true, ['higgs', 'scalar boson'],
    'Quantum of the Higgs field, which gives mass to the W, Z and the fermions. Observed in 2012.'),

  // ---- baryons ----
  P('Proton', 'baryon', 'fermion', 0.5, 1, true, ['p+'],
    'uud baryon; the only stable baryon, with a lifetime exceeding 10^34 years.'),
  P('Neutron', 'baryon', 'fermion', 0.5, 0, true, ['n0'],
    'udd baryon; free neutrons beta-decay with a mean lifetime of about 880 seconds.'),
  P('Lambda baryon', 'baryon', 'fermion', 0.5, 0, true, ['lambda', 'lambda0', 'lambda hyperon'],
    'uds hyperon, the lightest baryon carrying strangeness.'),
  P('Sigma baryon', 'baryon', 'fermion', 0.5, 1, true, ['sigma', 'sigma hyperon'],
    'Strange baryon triplet (uus, uds, dds) sitting just above the lambda in mass.'),
  P('Xi baryon', 'baryon', 'fermion', 0.5, -1, true, ['xi', 'cascade particle', 'cascade baryon'],
    'Doubly strange hyperon, called the cascade because it decays in a visible two-step chain.'),
  P('Omega baryon', 'baryon', 'fermion', 1.5, -1, true, ['omega', 'omega minus'],
    'sss baryon whose 1964 discovery confirmed the Eightfold Way and the quark model.'),
  P('Delta baryon', 'baryon', 'fermion', 1.5, 1, true, ['delta', 'delta resonance'],
    'Spin-3/2 excited nucleon resonance; the first hadron resonance ever found.'),
  P('Lambda b baryon', 'baryon', 'fermion', 0.5, 0, true, ['lambda b'],
    'udb baryon containing a bottom quark, studied extensively at LHCb.'),

  // ---- mesons ----
  P('Pion', 'meson', 'boson', 0, 1, true, ['pi meson', 'pi'],
    'Lightest meson; Yukawa predicted it in 1935 as the carrier of the nuclear force.'),
  P('Kaon', 'meson', 'boson', 0, 1, true, ['k meson', 'k'],
    'Strange meson in which CP violation was first observed, by Cronin and Fitch in 1964.'),
  P('Eta meson', 'meson', 'boson', 0, 0, true, ['eta'],
    'Neutral, flavourless meson, a near-SU(3) singlet partner of the pion octet.'),
  P('Rho meson', 'meson', 'boson', 1, 1, true, ['rho'],
    'Short-lived vector meson, essentially an excited spin-1 state of the pion.'),
  P('J/psi meson', 'meson', 'boson', 1, 0, true, ['j psi', 'jpsi', 'psi meson'],
    'Charm-anticharm bound state whose 1974 discovery established the charm quark.'),
  P('Upsilon meson', 'meson', 'boson', 1, 0, true, ['upsilon'],
    'Bottom-antibottom bound state found at Fermilab in 1977, revealing the b quark.'),
  P('D meson', 'meson', 'boson', 0, 1, true, ['d meson'],
    'Lightest meson carrying an unpaired charm quark.'),
  P('B meson', 'meson', 'boson', 0, 0, true, ['b meson'],
    'Meson containing a bottom quark; its oscillations probe CP violation.'),
  P('Phi meson', 'meson', 'boson', 1, 0, true, ['phi'],
    'Nearly pure strange-antistrange vector meson.'),

  // ---- quasiparticles (emergent, NOT PDG particles) ----
  P('Phonon', 'quasiparticle', 'boson', 0, 0, true, [],
    'Quantum of lattice vibration; carries heat and sound through a crystal.'),
  P('Magnon', 'quasiparticle', 'boson', 1, 0, true, [],
    'Quantised spin wave in a magnetically ordered lattice.'),
  P('Exciton', 'quasiparticle', 'boson', 0, 0, true, [],
    'Bound electron-hole pair; the primary excitation in a semiconductor after photon absorption.'),
  P('Polaron', 'quasiparticle', 'fermion', 0.5, -1, true, [],
    'Electron dressed by the lattice distortion it drags along with it.'),
  P('Plasmon', 'quasiparticle', 'boson', 0, 0, true, [],
    'Quantum of collective electron-density oscillation in a conductor.'),
  P('Polariton', 'quasiparticle', 'boson', 0, 0, true, [],
    'Hybrid of a photon and a material excitation, strongly coupled.'),
  P('Roton', 'quasiparticle', 'boson', 0, 0, true, [],
    'Excitation at the dip of the dispersion curve of superfluid helium-4, named by Landau.'),
  P('Anyon', 'quasiparticle', 'boson', 0, 0, true, [],
    'Two-dimensional excitation with exchange statistics between bosonic and fermionic.'),
  P('Holon', 'quasiparticle', 'fermion', 0, 1, true, [],
    'Charge-carrying fragment of an electron that has undergone spin-charge separation.'),
  P('Spinon', 'quasiparticle', 'fermion', 0.5, 0, true, [],
    'Spin-carrying fragment of an electron in a one-dimensional conductor.'),
  P('Skyrmion', 'quasiparticle', 'boson', 0, 0, true, [],
    'Topologically protected swirling spin texture, a candidate for dense magnetic memory.'),
  P('Majorana fermion', 'quasiparticle', 'fermion', 0.5, 0, false, ['majorana'],
    'Its own antiparticle. Claimed in condensed-matter systems; evidence remains contested.'),

  // ---- hypothetical ----
  P('Graviton', 'hypothetical', 'boson', 2, 0, false, [],
    'Proposed spin-2 quantum of the gravitational field. Not observed.'),
  P('Axion', 'hypothetical', 'boson', 0, 0, false, [],
    'Light pseudoscalar proposed to solve the strong CP problem; also a dark-matter candidate.'),
  P('Magnetic monopole', 'hypothetical', 'boson', 0, 0, false, ['monopole'],
    "Isolated magnetic charge. Dirac showed one would explain electric charge quantisation."),
  P('Sterile neutrino', 'hypothetical', 'fermion', 0.5, 0, false, [],
    'Hypothetical neutrino interacting only through gravity and mixing.'),
  P('Neutralino', 'hypothetical', 'fermion', 0.5, 0, false, [],
    'Lightest supersymmetric particle in many SUSY models; a classic WIMP candidate.'),
  P('Tachyon', 'hypothetical', 'boson', 0, 0, false, [],
    'Hypothetical faster-than-light particle; in modern field theory it signals an unstable vacuum.'),
  P('Preon', 'hypothetical', 'fermion', 0.5, 0, false, [],
    'Conjectured constituent of quarks and leptons. No experimental support.'),
  P('Dilaton', 'hypothetical', 'boson', 0, 0, false, [],
    'Scalar partner of the graviton arising in string theory and Kaluza-Klein models.'),
];

export const SM_ELEMENTARY = PARTICLES.filter((p) => p.elementary);
export const FERMIONS = PARTICLES.filter((p) => p.statistics === 'fermion');
export const BOSONS = PARTICLES.filter((p) => p.statistics === 'boson');
