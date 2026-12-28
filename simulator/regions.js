/* Friendly names for FTC Scout region codes. Special codes are named after the events listed under them. */
(function (root) {
  const US = { AK: 'Alaska', AL: 'Alabama', AR: 'Arkansas', AZ: 'Arizona', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', IA: 'Iowa', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', KY: 'Kentucky', LA: 'Louisiana', MA: 'Massachusetts', MD: 'Maryland', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MT: 'Montana', NC: 'North Carolina', ND: 'North Dakota', NE: 'Nebraska', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NV: 'Nevada', NY: 'New York', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', PR: 'Puerto Rico', RI: 'Rhode Island', SC: 'South Carolina', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VA: 'Virginia', VT: 'Vermont', WA: 'Washington', WI: 'Wisconsin', WV: 'West Virginia', WY: 'Wyoming' };
  const CAN = { AB: 'Alberta', BC: 'British Columbia', NL: 'Newfoundland and Labrador', ON: 'Ontario', QC: 'Quebec' };
  const US_SPECIAL = {
    USCALA: 'California: Los Angeles area (SoCal)', USCALS: 'California: Los Angeles Unified schools', USCANO: 'California: Northern', USCASD: 'California: San Diego',
    USCHS: 'Chesapeake (Maryland and Virginia events)', USMOKS: 'Missouri and Kansas', USNYEX: 'New York: Excelsior (upstate)', USNYLI: 'New York: Long Island', USNYNY: 'New York: New York City',
    USTXCE: 'Texas: Central', USTXHO: 'Texas: Houston', USTXNO: 'Texas: North', USTXSO: 'Texas: South', USTXWP: 'Texas: West and Panhandle',
  };
  const OTHER = { CMPZ2: 'FIRST World Championship', FPE: 'Premier events', ONADOD: 'Military and Diplomatic', USARL: 'Adventist Robotics League', USFCT: 'Four Corners Tribal', CMPIC: 'Championship code', ECB: 'Other region code', IND: 'Other region code' };
  let intl = null; try { intl = new Intl.DisplayNames(['en'], { type: 'region' }); } catch (e) { /* codes are shown as they are */ }

  function describe(c) {
    if (OTHER[c]) return { group: 'Championships and other', name: OTHER[c] };
    if (US_SPECIAL[c]) return { group: 'United States', name: US_SPECIAL[c] };
    if (/^US[A-Z]{2}$/.test(c) && US[c.slice(2)]) return { group: 'United States', name: US[c.slice(2)] };
    if (/^CA[A-Z]{2}$/.test(c)) return { group: 'Canada', name: CAN[c.slice(2)] || c };
    if (c === 'HKG') return { group: 'International', name: 'Hong Kong' };
    let name = c; if (/^[A-Z]{2}$/.test(c) && intl) name = intl.of(c) || c;
    return { group: name === c ? 'Championships and other' : 'International', name };
  }
  // <optgroup> markup, sorted by group then name; each label ends with the code so it can be searched
  function options(codes, esc) {
    const groups = ['United States', 'Canada', 'International', 'Championships and other'];
    const list = codes.map(c => Object.assign({ c }, describe(c))).sort((a, b) => a.name.localeCompare(b.name));
    return '<option value="">Choose a region</option>' + groups.map(g => {
      const mine = list.filter(x => x.group === g);
      return mine.length ? `<optgroup label="${g}">${mine.map(x => `<option value="${esc(x.c)}">${esc(x.name)} (${esc(x.c)})</option>`).join('')}</optgroup>` : '';
    }).join('');
  }
  root.FTCRegions = { describe, options };
})(window);
