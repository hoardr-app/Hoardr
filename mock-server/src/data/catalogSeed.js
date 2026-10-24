/* eslint-env node */
// The mock catalog (stand-in for the catalog layer, ARCHITECTURE.md §6.2):
// a few entries per hobby for barcode scans and GET /catalog/search. Entries
// with a `barcode` (GTIN-13) are scannable.

const entry = (id, source, name, { barcode = null, estimatedValue = null, metadata = {} } = {}) => ({
  id,
  source,
  name,
  imageUrl: null,
  estimatedValue,
  metadata,
  barcode,
});

const ENTRIES = [
  // Scannable (also printed on startup).
  entry('cat_zelda_totk', 'igdb', 'The Legend of Zelda: Tears of the Kingdom', {
    barcode: '0045496590741',
    estimatedValue: 45,
    metadata: { platform: 'Nintendo Switch' },
  }),
  entry('cat_lego_xwing', 'bricklink', 'LEGO Star Wars X-Wing Starfighter', {
    barcode: '5702017415498',
    estimatedValue: 85,
    metadata: { pieceCount: 731, setNumber: '75355' },
  }),
  entry('cat_pkmn_obsidian_etb', 'tcg', 'Pokémon TCG: Obsidian Flames Elite Trainer Box', {
    barcode: '0820650850813',
    estimatedValue: 62.5,
    metadata: { set: 'Obsidian Flames', productType: 'Elite Trainer Box' },
  }),
  entry('cat_funko_vader', 'upc', 'Funko Pop! Star Wars: Darth Vader #01', { barcode: '0045557340018', metadata: { brand: 'Funko' } }),

  // Search only.
  entry('cat_lego_falcon_ucs', 'bricklink', 'LEGO Star Wars Millennium Falcon UCS', { estimatedValue: 850, metadata: { setNumber: '75192' } }),
  entry('cat_lego_atat_ucs', 'bricklink', 'LEGO Star Wars AT-AT UCS', { estimatedValue: 900, metadata: { setNumber: '75313' } }),
  entry('cat_lego_slave1', 'bricklink', 'LEGO Star Wars Slave I UCS', { estimatedValue: 400, metadata: { setNumber: '75060' } }),
  entry('cat_lego_snowspeeder', 'bricklink', 'LEGO Star Wars Snowspeeder UCS', { estimatedValue: 250, metadata: { setNumber: '75144' } }),
  entry('cat_lego_cloud_city', 'bricklink', 'LEGO Star Wars Cloud City', { estimatedValue: 700, metadata: { setNumber: '10123' } }),
  entry('cat_lego_razor_crest', 'bricklink', 'LEGO Star Wars The Razor Crest UCS', { estimatedValue: 600, metadata: { setNumber: '75331' } }),
  entry('cat_lego_hogwarts', 'bricklink', 'LEGO Harry Potter Hogwarts Castle', { estimatedValue: 470, metadata: { setNumber: '71043' } }),
  entry('cat_pkmn_charizard_base', 'tcg', 'Charizard — Base Set 4/102', { estimatedValue: 350, metadata: { set: 'Base Set' } }),
  entry('cat_pkmn_blastoise_base', 'tcg', 'Blastoise — Base Set 2/102', { estimatedValue: 220, metadata: { set: 'Base Set' } }),
  entry('cat_pkmn_venusaur_base', 'tcg', 'Venusaur — Base Set 15/102', { estimatedValue: 90, metadata: { set: 'Base Set' } }),
  entry('cat_pkmn_mewtwo_base', 'tcg', 'Mewtwo — Base Set 10/102', { estimatedValue: 30, metadata: { set: 'Base Set' } }),
  entry('cat_pkmn_pikachu_base', 'tcg', 'Pikachu — Base Set 58/102', { estimatedValue: 3, metadata: { set: 'Base Set' } }),
  entry('cat_pkmn_lugia_neo', 'tcg', 'Lugia — Neo Genesis 9/111', { estimatedValue: 280, metadata: { set: 'Neo Genesis' } }),
  entry('cat_pkmn_surging_etb', 'tcg', 'Pokémon TCG: Surging Sparks Elite Trainer Box', { estimatedValue: 55, metadata: { productType: 'Elite Trainer Box' } }),
  entry('cat_earthbound_snes', 'igdb', 'EarthBound', { estimatedValue: 420, metadata: { platform: 'SNES' } }),
  entry('cat_chrono_trigger_snes', 'igdb', 'Chrono Trigger', { estimatedValue: 250, metadata: { platform: 'SNES' } }),
  entry('cat_super_metroid_snes', 'igdb', 'Super Metroid', { estimatedValue: 120, metadata: { platform: 'SNES' } }),
  entry('cat_ff6_snes', 'igdb', 'Final Fantasy III (VI)', { estimatedValue: 150, metadata: { platform: 'SNES' } }),
  entry('cat_zelda_botw', 'igdb', 'The Legend of Zelda: Breath of the Wild', { estimatedValue: 35, metadata: { platform: 'Nintendo Switch' } }),
  entry('cat_metroid_dread', 'igdb', 'Metroid Dread', { estimatedValue: 40, metadata: { platform: 'Nintendo Switch' } }),
  entry('cat_hollow_knight', 'igdb', 'Hollow Knight', { estimatedValue: 15, metadata: { platform: 'PC' } }),
  entry('cat_funko_mando', 'upc', 'Funko Pop! Star Wars: The Mandalorian #326', { estimatedValue: 15, metadata: { brand: 'Funko' } }),
  entry('cat_funko_grogu', 'upc', 'Funko Pop! Star Wars: Grogu #368', { estimatedValue: 12, metadata: { brand: 'Funko' } }),
  entry('cat_gameboy_color', 'manual', 'Nintendo Game Boy Color (Atomic Purple)', { estimatedValue: 90, metadata: { category: 'Retro tech' } }),
];

const catalogItems = new Map(ENTRIES.map(e => [e.id, e]));
const catalogByBarcode = new Map(ENTRIES.filter(e => e.barcode).map(e => [e.barcode, e]));

module.exports = { catalogItems, catalogByBarcode };
