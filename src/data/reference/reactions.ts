/**
 * Named organic reactions.
 *
 * Provenance: IUPAC Gold Book; Merck Index "Organic Name Reactions"; Kurti &
 * Czako, "Strategic Applications of Named Reactions in Organic Synthesis".
 * `year` is the year of the original report; 0 where attribution is spread
 * across several papers and no single year is defensible.
 *
 * `tier` separates syllabus familiarity from rarity:
 *   1 = standard school/JEE-Main syllabus
 *   2 = JEE-Advanced / undergraduate core
 *   3 = graduate / specialist
 */

export interface NamedReaction {
  name: string;
  year: number;
  tier: 1 | 2 | 3;
  aliases: string[];
  description: string;
}

// name|year|tier|aliases(;)|description
const RAW = `
Aldol condensation|1872|1||Base- or acid-catalysed coupling of two carbonyls to a beta-hydroxy carbonyl, which dehydrates to an enone.
Cannizzaro reaction|1853|1||Disproportionation of an aldehyde lacking alpha-hydrogens into an alcohol and a carboxylate.
Clemmensen reduction|1913|1||Reduces a ketone to a methylene using zinc amalgam in concentrated HCl. The acidic counterpart of Wolff-Kishner.
Wolff-Kishner reduction|1911|1||Reduces a carbonyl to a methylene via the hydrazone under strong base. The basic counterpart of Clemmensen.
Friedel-Crafts alkylation|1877|1||Lewis-acid-catalysed attachment of an alkyl group to an arene. Prone to carbocation rearrangement and polyalkylation.
Friedel-Crafts acylation|1877|1||Lewis-acid-catalysed acylation of an arene. Avoids the rearrangement problem of alkylation.
Grignard reaction|1900|1|grignard;grignard reagent|Organomagnesium halide adds to a carbonyl, forming a new carbon-carbon bond. Nobel Prize 1912.
Wittig reaction|1954|1||Phosphorus ylide converts a carbonyl into an alkene with defined position. Nobel Prize 1979.
Diels-Alder reaction|1928|1|diels alder;4+2 cycloaddition|Thermal [4+2] cycloaddition of a diene and a dienophile. Suprafacial and stereospecific. Nobel Prize 1950.
Claisen condensation|1887|1||Base-mediated coupling of two esters to a beta-keto ester.
Claisen rearrangement|1912|2||[3,3]-sigmatropic shift of an allyl vinyl ether to a gamma,delta-unsaturated carbonyl.
Cope rearrangement|1940|2||[3,3]-sigmatropic shift of a 1,5-diene. The oxy-Cope variant is far faster.
Beckmann rearrangement|1886|1||Acid-promoted conversion of a ketoxime to an amide; the industrial route to caprolactam.
Hofmann bromamide reaction|1881|1|hofmann degradation;hofmann rearrangement|Amide to a primary amine with one fewer carbon, using bromine and base.
Hofmann elimination|1851|1|hofmann rule|Exhaustive methylation then elimination, giving the LESS substituted alkene.
Curtius rearrangement|1890|2||Acyl azide loses nitrogen to give an isocyanate, then an amine. Retains configuration.
Schmidt reaction|1924|2||Hydrazoic acid converts carboxylic acids, ketones or aldehydes into amines, amides or nitriles.
Lossen rearrangement|1872|3||Activated hydroxamic acid rearranges to an isocyanate.
Pinacol-pinacolone rearrangement|1860|1|pinacol rearrangement|Acid-catalysed 1,2-shift turning a vicinal diol into a ketone.
Benzilic acid rearrangement|1838|2||1,2-diketone rearranges under base to an alpha-hydroxy acid.
Favorskii rearrangement|1894|2||alpha-Halo ketone contracts its ring via a cyclopropanone intermediate.
Baeyer-Villiger oxidation|1899|2||Peracid inserts an oxygen next to a carbonyl, turning a ketone into an ester.
Swern oxidation|1978|2||DMSO, oxalyl chloride and base oxidise an alcohol to a carbonyl without over-oxidation.
Jones oxidation|1946|2||Chromic acid in acetone oxidises secondary alcohols to ketones and primary ones to acids.
Dess-Martin oxidation|1983|3|dess martin periodinane|Hypervalent iodine reagent oxidises alcohols under mild, neutral conditions.
Oppenauer oxidation|1937|3||Aluminium alkoxide oxidises a secondary alcohol to a ketone. The reverse of MPV reduction.
Meerwein-Ponndorf-Verley reduction|1925|3|mpv reduction|Aluminium isopropoxide reduces a ketone via a six-membered hydride transfer.
Birch reduction|1944|2||Sodium in liquid ammonia partially reduces an arene to a 1,4-cyclohexadiene.
Rosenmund reduction|1918|1||Acyl chloride reduced to an aldehyde over palladium poisoned with barium sulfate.
Stephen reaction|1925|2||Nitrile reduced by stannous chloride and HCl to an aldehyde via an imine salt.
Gattermann reaction|1890|2||Diazonium salt plus copper powder and HX gives an aryl halide.
Gattermann-Koch reaction|1897|2||Formylates an arene with CO and HCl under a Lewis acid, giving benzaldehyde.
Sandmeyer reaction|1884|1||Copper(I) halide or cyanide replaces a diazonium group on an arene.
Reimer-Tiemann reaction|1876|1||Chloroform and base formylate phenol ortho, via dichlorocarbene.
Kolbe-Schmitt reaction|1860|1|kolbe reaction|Carboxylates phenoxide with CO2 under pressure; the industrial route to salicylic acid.
Kolbe electrolysis|1849|2||Electrolytic decarboxylative dimerisation of carboxylate salts.
Perkin reaction|1868|1||Aromatic aldehyde plus anhydride and its carboxylate salt gives a cinnamic acid.
Knoevenagel condensation|1894|2||Amine-catalysed condensation of an active methylene with a carbonyl.
Michael addition|1887|1|michael reaction;conjugate addition|1,4-addition of a stabilised carbanion to an alpha,beta-unsaturated carbonyl.
Mannich reaction|1912|2||Three-component amino-alkylation producing a beta-amino carbonyl.
Hell-Volhard-Zelinsky reaction|1881|1|hvz reaction|Brominates a carboxylic acid at the alpha position using PBr3 and Br2.
Wurtz reaction|1855|1||Sodium couples two alkyl halides in dry ether to a symmetrical alkane.
Wurtz-Fittig reaction|1864|1||Couples an aryl halide with an alkyl halide using sodium.
Fittig reaction|1862|2||Sodium couples two aryl halides to a biaryl.
Ullmann reaction|1901|2||Copper-mediated coupling of two aryl halides at high temperature.
Suzuki coupling|1979|2|suzuki miyaura coupling|Palladium couples an organoboron with an organohalide. Nobel Prize 2010.
Heck reaction|1972|2|mizoroki heck reaction|Palladium couples an alkene with an aryl or vinyl halide. Nobel Prize 2010.
Sonogashira coupling|1975|3||Palladium and copper couple a terminal alkyne with an aryl or vinyl halide.
Stille coupling|1978|3||Palladium couples an organostannane with an organohalide.
Negishi coupling|1977|3||Palladium couples an organozinc with an organohalide. Nobel Prize 2010.
Buchwald-Hartwig amination|1994|3||Palladium forms a carbon-nitrogen bond between an amine and an aryl halide.
Olefin metathesis|1971|3|grubbs metathesis;ring closing metathesis|Metal carbene swaps alkene partners. Nobel Prize 2005.
Simmons-Smith reaction|1958|3||Zinc carbenoid cyclopropanates an alkene stereospecifically.
Sharpless epoxidation|1980|3||Titanium-tartrate catalyst epoxidises allylic alcohols enantioselectively. Nobel Prize 2001.
Sharpless dihydroxylation|1987|3|asymmetric dihydroxylation|Osmium with a chiral ligand gives a syn diol with high enantioselectivity.
Corey-Chaykovsky reaction|1962|3||Sulfur ylide converts a carbonyl into an epoxide rather than an alkene.
Appel reaction|1975|3||Converts an alcohol to a halide using CBr4 and triphenylphosphine, with inversion.
Mitsunobu reaction|1967|3||Couples an alcohol with an acidic pronucleophile, inverting the stereocentre.
Finkelstein reaction|1910|1||Halide exchange driven by the insolubility of NaCl or NaBr in acetone.
Williamson ether synthesis|1850|1||Alkoxide displaces a halide by SN2 to give an ether.
Gabriel phthalimide synthesis|1887|1|gabriel synthesis|Phthalimide anion alkylated then cleaved to give a clean primary amine.
Strecker synthesis|1850|2||Aldehyde, ammonia and cyanide give an alpha-amino nitrile, hydrolysed to an amino acid.
Hantzsch pyridine synthesis|1881|3||Four-component assembly of a dihydropyridine, then oxidation to a pyridine.
Fischer indole synthesis|1883|2||Arylhydrazone cyclises under acid to an indole.
Fischer esterification|1895|1||Acid-catalysed, reversible condensation of a carboxylic acid and an alcohol.
Vilsmeier-Haack reaction|1927|2||DMF and POCl3 formylate an electron-rich arene.
Dieckmann condensation|1894|2||Intramolecular Claisen condensation of a diester to a cyclic beta-keto ester.
Robinson annulation|1935|2||Michael addition followed by intramolecular aldol, building a new six-membered ring.
Ritter reaction|1948|3||A carbocation is trapped by a nitrile and hydrolysed to an amide.
Etard reaction|1877|1||Chromyl chloride oxidises a methyl arene to an aromatic aldehyde.
Riley oxidation|1932|3||Selenium dioxide oxidises a position alpha to a carbonyl.
Carbylamine reaction|1868|1|isocyanide test;hofmann isocyanide test|Primary amine, chloroform and base give a foul-smelling isocyanide. A classic amine test.
Hunsdiecker reaction|1939|2||Silver carboxylate and bromine give an alkyl halide with loss of CO2.
Arndt-Eistert homologation|1935|3||Diazoketone undergoes Wolff rearrangement to extend a chain by one carbon.
Bouveault-Blanc reduction|1903|3||Sodium in ethanol reduces an ester to a primary alcohol.
Darzens condensation|1904|3||Alpha-halo ester and a carbonyl give a glycidic ester.
Reformatsky reaction|1887|2||Zinc inserts into an alpha-halo ester, which then adds to a carbonyl.
Barbier reaction|1899|3||One-pot organometallic addition; the ancestor of the Grignard reaction.
Paal-Knorr synthesis|1884|3||1,4-dicarbonyl cyclises to a furan, pyrrole or thiophene.
Skraup synthesis|1880|3||Aniline, glycerol and an oxidant assemble a quinoline.
Pechmann condensation|1883|3||Phenol and a beta-keto ester give a coumarin.
Zinin reduction|1842|2||Sulfide reduces a nitroarene to an aniline, selectively for one nitro group.
Leuckart reaction|1885|3||Reductive amination of a carbonyl using formic acid or formamide.
Eschweiler-Clarke methylation|1905|3||Formaldehyde and formic acid exhaustively methylate an amine without quaternising it.
Tishchenko reaction|1906|3||Aluminium alkoxide disproportionates two aldehydes into an ester.
Wagner-Meerwein rearrangement|1899|2||1,2-alkyl or hydride shift converting one carbocation into a more stable one.
Tollens test|1881|1|silver mirror test|Ammoniacal silver nitrate deposits a silver mirror with an aldehyde.
Fehling test|1849|1||Alkaline copper tartrate gives a red Cu2O precipitate with an aliphatic aldehyde.
Lucas test|1930|1||ZnCl2 in HCl distinguishes primary, secondary and tertiary alcohols by turbidity rate.
Azo coupling|1858|1||Diazonium salt attacks an activated arene, producing an azo dye.
Prins reaction|1919|3||Acid-catalysed addition of an aldehyde to an alkene.
Nef reaction|1894|3||Primary or secondary nitroalkane salt hydrolyses to a carbonyl.
Chichibabin reaction|1914|3||Sodium amide aminates pyridine directly at the 2-position.
Bucherer reaction|1904|3||Reversible interconversion of a naphthol and a naphthylamine via bisulfite.
`.trim();

export const REACTIONS: NamedReaction[] = RAW.split('\n').map((line) => {
  const [name, year, tier, aliases, description] = line.split('|');
  return {
    name: name!,
    year: Number(year),
    tier: Number(tier) as 1 | 2 | 3,
    aliases: (aliases ?? '').split(';').map((s) => s.trim()).filter(Boolean),
    description: description!,
  };
});
