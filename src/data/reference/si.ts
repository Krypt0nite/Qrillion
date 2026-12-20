/**
 * SI units and physical constants.
 * Provenance: BIPM, "The International System of Units (SI)", 9th edition
 * (2019 redefinition); CODATA 2018 recommended values.
 */

export interface SIUnit {
  name: string;
  symbol: string;
  quantity: string;
  kind: 'base' | 'derived-special' | 'accepted-non-si';
  aliases: string[];
  description: string;
}

/** The 7 SI base units. */
export const SI_BASE: SIUnit[] = [
  { name: 'Metre', symbol: 'm', quantity: 'length', kind: 'base', aliases: ['meter'],
    description: 'Base unit of length, fixed by defining the speed of light as 299 792 458 m/s.' },
  { name: 'Kilogram', symbol: 'kg', quantity: 'mass', kind: 'base', aliases: ['kilogramme'],
    description: 'Base unit of mass, defined since 2019 by fixing the Planck constant h.' },
  { name: 'Second', symbol: 's', quantity: 'time', kind: 'base', aliases: [],
    description: 'Base unit of time, defined by the caesium-133 hyperfine transition frequency.' },
  { name: 'Ampere', symbol: 'A', quantity: 'electric current', kind: 'base', aliases: ['amp'],
    description: 'Base unit of electric current, defined by fixing the elementary charge e.' },
  { name: 'Kelvin', symbol: 'K', quantity: 'thermodynamic temperature', kind: 'base', aliases: [],
    description: 'Base unit of temperature, defined by fixing the Boltzmann constant k.' },
  { name: 'Mole', symbol: 'mol', quantity: 'amount of substance', kind: 'base', aliases: [],
    description: 'Base unit of amount of substance, containing exactly 6.02214076x10^23 entities.' },
  { name: 'Candela', symbol: 'cd', quantity: 'luminous intensity', kind: 'base', aliases: [],
    description: 'Base unit of luminous intensity, weighted by the human photopic response.' },
];

/** The 22 SI derived units that have special names. */
export const SI_DERIVED: SIUnit[] = [
  { name: 'Radian', symbol: 'rad', quantity: 'plane angle', kind: 'derived-special', aliases: [],
    description: 'Plane angle; dimensionless, m/m.' },
  { name: 'Steradian', symbol: 'sr', quantity: 'solid angle', kind: 'derived-special', aliases: [],
    description: 'Solid angle; dimensionless, m^2/m^2.' },
  { name: 'Hertz', symbol: 'Hz', quantity: 'frequency', kind: 'derived-special', aliases: [],
    description: 'Frequency, s^-1. Named for Heinrich Hertz.' },
  { name: 'Newton', symbol: 'N', quantity: 'force', kind: 'derived-special', aliases: [],
    description: 'Force, kg*m/s^2.' },
  { name: 'Pascal', symbol: 'Pa', quantity: 'pressure', kind: 'derived-special', aliases: [],
    description: 'Pressure or stress, N/m^2.' },
  { name: 'Joule', symbol: 'J', quantity: 'energy', kind: 'derived-special', aliases: [],
    description: 'Energy, work or heat, N*m.' },
  { name: 'Watt', symbol: 'W', quantity: 'power', kind: 'derived-special', aliases: [],
    description: 'Power or radiant flux, J/s.' },
  { name: 'Coulomb', symbol: 'C', quantity: 'electric charge', kind: 'derived-special', aliases: [],
    description: 'Electric charge, A*s.' },
  { name: 'Volt', symbol: 'V', quantity: 'electric potential', kind: 'derived-special', aliases: [],
    description: 'Electric potential difference, W/A.' },
  { name: 'Farad', symbol: 'F', quantity: 'capacitance', kind: 'derived-special', aliases: [],
    description: 'Capacitance, C/V. Named for Michael Faraday.' },
  { name: 'Ohm', symbol: 'ohm', quantity: 'electric resistance', kind: 'derived-special', aliases: [],
    description: 'Electrical resistance, V/A.' },
  { name: 'Siemens', symbol: 'S', quantity: 'electric conductance', kind: 'derived-special', aliases: ['mho'],
    description: 'Electrical conductance, the reciprocal of the ohm.' },
  { name: 'Weber', symbol: 'Wb', quantity: 'magnetic flux', kind: 'derived-special', aliases: [],
    description: 'Magnetic flux, V*s.' },
  { name: 'Tesla', symbol: 'T', quantity: 'magnetic flux density', kind: 'derived-special', aliases: [],
    description: 'Magnetic flux density, Wb/m^2.' },
  { name: 'Henry', symbol: 'H', quantity: 'inductance', kind: 'derived-special', aliases: [],
    description: 'Inductance, Wb/A. Named for Joseph Henry.' },
  { name: 'Degree Celsius', symbol: 'degC', quantity: 'Celsius temperature', kind: 'derived-special', aliases: ['celsius', 'centigrade'],
    description: 'Celsius temperature; the same size as the kelvin, offset by 273.15.' },
  { name: 'Lumen', symbol: 'lm', quantity: 'luminous flux', kind: 'derived-special', aliases: [],
    description: 'Luminous flux, cd*sr.' },
  { name: 'Lux', symbol: 'lx', quantity: 'illuminance', kind: 'derived-special', aliases: [],
    description: 'Illuminance, lm/m^2.' },
  { name: 'Becquerel', symbol: 'Bq', quantity: 'radioactivity', kind: 'derived-special', aliases: [],
    description: 'Activity of a radionuclide: one decay per second.' },
  { name: 'Gray', symbol: 'Gy', quantity: 'absorbed dose', kind: 'derived-special', aliases: [],
    description: 'Absorbed radiation dose, J/kg.' },
  { name: 'Sievert', symbol: 'Sv', quantity: 'equivalent dose', kind: 'derived-special', aliases: [],
    description: 'Dose equivalent, J/kg, weighted by biological effect. Distinct from the gray.' },
  { name: 'Katal', symbol: 'kat', quantity: 'catalytic activity', kind: 'derived-special', aliases: [],
    description: 'Catalytic activity, mol/s. The least familiar of the 22.' },
];

export interface PhysConstant {
  name: string;
  symbol: string;
  value: string;
  exact: boolean;
  aliases: string[];
  description: string;
}

export const CONSTANTS: PhysConstant[] = [
  { name: 'Speed of light in vacuum', symbol: 'c', value: '299792458 m/s', exact: true, aliases: ['speed of light', 'c'],
    description: 'Exact by definition since 1983; it defines the metre.' },
  { name: 'Planck constant', symbol: 'h', value: '6.62607015e-34 J*s', exact: true, aliases: ['plancks constant'],
    description: 'Exact since 2019; it defines the kilogram.' },
  { name: 'Reduced Planck constant', symbol: 'hbar', value: '1.054571817e-34 J*s', exact: false, aliases: ['h bar', 'dirac constant'],
    description: 'h/2pi, the natural quantum of angular momentum.' },
  { name: 'Elementary charge', symbol: 'e', value: '1.602176634e-19 C', exact: true, aliases: ['electron charge'],
    description: 'Exact since 2019; it defines the ampere.' },
  { name: 'Boltzmann constant', symbol: 'k', value: '1.380649e-23 J/K', exact: true, aliases: ['k b'],
    description: 'Exact since 2019; it defines the kelvin. Bridges energy and temperature.' },
  { name: 'Avogadro constant', symbol: 'N_A', value: '6.02214076e23 /mol', exact: true, aliases: ['avogadros number'],
    description: 'Exact since 2019; it defines the mole.' },
  { name: 'Gravitational constant', symbol: 'G', value: '6.67430e-11 m^3/(kg*s^2)', exact: false, aliases: ['newton constant', 'big g'],
    description: 'The least precisely measured of the major constants.' },
  { name: 'Fine-structure constant', symbol: 'alpha', value: '1/137.035999', exact: false, aliases: ['alpha', 'sommerfeld constant'],
    description: 'Dimensionless strength of the electromagnetic interaction. Feynman called it a magic number.' },
  { name: 'Rydberg constant', symbol: 'R_inf', value: '10973731.568 /m', exact: false, aliases: ['rydberg'],
    description: 'Sets the hydrogen spectral line positions; among the most precisely measured constants.' },
  { name: 'Stefan-Boltzmann constant', symbol: 'sigma', value: '5.670374419e-8 W/(m^2*K^4)', exact: true, aliases: ['stefan constant'],
    description: 'Total blackbody radiant exitance per unit area, proportional to T^4.' },
  { name: 'Vacuum permittivity', symbol: 'epsilon_0', value: '8.8541878128e-12 F/m', exact: false, aliases: ['electric constant', 'permittivity of free space'],
    description: 'Appears in Coulomb law; no longer exact after the 2019 redefinition.' },
  { name: 'Vacuum permeability', symbol: 'mu_0', value: '1.25663706212e-6 N/A^2', exact: false, aliases: ['magnetic constant', 'permeability of free space'],
    description: 'Was exactly 4pi x 10^-7 before 2019; now measured.' },
  { name: 'Bohr radius', symbol: 'a_0', value: '5.29177210903e-11 m', exact: false, aliases: [],
    description: 'Most probable electron-proton distance in ground-state hydrogen.' },
  { name: 'Bohr magneton', symbol: 'mu_B', value: '9.2740100783e-24 J/T', exact: false, aliases: [],
    description: 'Natural unit of electron magnetic moment.' },
  { name: 'Gas constant', symbol: 'R', value: '8.314462618 J/(mol*K)', exact: true, aliases: ['universal gas constant', 'molar gas constant'],
    description: 'N_A times k; appears in the ideal gas law.' },
  { name: 'Faraday constant', symbol: 'F', value: '96485.33212 C/mol', exact: true, aliases: [],
    description: 'Charge per mole of electrons; central to electrolysis.' },
  { name: 'Hubble constant', symbol: 'H_0', value: '~70 km/s/Mpc', exact: false, aliases: ['hubble parameter'],
    description: 'Present expansion rate. Local and CMB measurements disagree: the Hubble tension.' },
  { name: 'Planck length', symbol: 'l_P', value: '1.616255e-35 m', exact: false, aliases: [],
    description: 'Scale at which quantum gravity is expected to matter.' },
  { name: 'Wien displacement constant', symbol: 'b', value: '2.897771955e-3 m*K', exact: true, aliases: ['wien constant'],
    description: 'Peak blackbody wavelength times temperature.' },
  { name: 'Josephson constant', symbol: 'K_J', value: '483597.8484 GHz/V', exact: true, aliases: [],
    description: '2e/h; underpins the modern voltage standard.' },
  { name: 'von Klitzing constant', symbol: 'R_K', value: '25812.80745 ohm', exact: true, aliases: [],
    description: 'h/e^2; the quantum Hall resistance standard.' },
];
