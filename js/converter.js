/**
 * Comprehensive Unit Converter engine.
 */
(function (root) {
  const { cleanNumber } =
    root.OmniCalc?.MathEngine || (typeof require === 'function' ? require('./math-engine.js') : {});

  const UNIT_CATEGORIES = {
    Length: {
      base: 'm',
      units: {
        m: { name: 'Meter (m)', factor: 1 },
        km: { name: 'Kilometer (km)', factor: 1000 },
        cm: { name: 'Centimeter (cm)', factor: 0.01 },
        mm: { name: 'Millimeter (mm)', factor: 0.001 },
        um: { name: 'Micrometer (µm)', factor: 1e-6 },
        nm: { name: 'Nanometer (nm)', factor: 1e-9 },
        mi: { name: 'Mile (mi)', factor: 1609.344 },
        yd: { name: 'Yard (yd)', factor: 0.9144 },
        ft: { name: 'Foot (ft)', factor: 0.3048 },
        in: { name: 'Inch (in)', factor: 0.0254 },
        nmi: { name: 'Nautical Mile (nmi)', factor: 1852 },
      },
    },
    Mass: {
      base: 'kg',
      units: {
        kg: { name: 'Kilogram (kg)', factor: 1 },
        g: { name: 'Gram (g)', factor: 0.001 },
        mg: { name: 'Milligram (mg)', factor: 1e-6 },
        t: { name: 'Metric Ton (t)', factor: 1000 },
        lb: { name: 'Pound (lb)', factor: 0.45359237 },
        oz: { name: 'Ounce (oz)', factor: 0.028349523125 },
        st: { name: 'Stone (st)', factor: 6.35029318 },
      },
    },
    Temperature: {
      special: true,
      units: {
        C: { name: 'Celsius (°C)' },
        F: { name: 'Fahrenheit (°F)' },
        K: { name: 'Kelvin (K)' },
      },
    },
    Area: {
      base: 'm2',
      units: {
        m2: { name: 'Square Meter (m²)', factor: 1 },
        km2: { name: 'Square Kilometer (km²)', factor: 1e6 },
        cm2: { name: 'Square Centimeter (cm²)', factor: 1e-4 },
        ha: { name: 'Hectare (ha)', factor: 10000 },
        ac: { name: 'Acre (ac)', factor: 4046.8564224 },
        ft2: { name: 'Square Foot (ft²)', factor: 0.09290304 },
        in2: { name: 'Square Inch (in²)', factor: 0.00064516 },
        mi2: { name: 'Square Mile (mi²)', factor: 2589988.110336 },
      },
    },
    Volume: {
      base: 'L',
      units: {
        L: { name: 'Liter (L)', factor: 1 },
        mL: { name: 'Milliliter (mL)', factor: 0.001 },
        m3: { name: 'Cubic Meter (m³)', factor: 1000 },
        gal: { name: 'US Gallon (gal)', factor: 3.785411784 },
        qt: { name: 'US Quart (qt)', factor: 0.946352946 },
        pt: { name: 'US Pint (pt)', factor: 0.473176473 },
        cup: { name: 'US Cup (cup)', factor: 0.2365882365 },
        floz: { name: 'US Fluid Ounce (fl oz)', factor: 0.0295735295625 },
      },
    },
    Speed: {
      base: 'mps',
      units: {
        mps: { name: 'Meters / sec (m/s)', factor: 1 },
        kmh: { name: 'Kilometers / hr (km/h)', factor: 1 / 3.6 },
        mph: { name: 'Miles / hr (mph)', factor: 0.44704 },
        kn: { name: 'Knot (kn)', factor: 0.5144444444 },
        mach: { name: 'Mach (at sea level)', factor: 340.29 },
      },
    },
    Time: {
      base: 's',
      units: {
        s: { name: 'Second (s)', factor: 1 },
        ms: { name: 'Millisecond (ms)', factor: 0.001 },
        min: { name: 'Minute (min)', factor: 60 },
        h: { name: 'Hour (h)', factor: 3600 },
        d: { name: 'Day (d)', factor: 86400 },
        wk: { name: 'Week (wk)', factor: 604800 },
        yr: { name: 'Year (365d)', factor: 31536000 },
      },
    },
    Data: {
      base: 'B',
      units: {
        B: { name: 'Byte (B)', factor: 1 },
        KB: { name: 'Kilobyte (KB)', factor: 1024 },
        MB: { name: 'Megabyte (MB)', factor: 1024 ** 2 },
        GB: { name: 'Gigabyte (GB)', factor: 1024 ** 3 },
        TB: { name: 'Terabyte (TB)', factor: 1024 ** 4 },
        PB: { name: 'Petabyte (PB)', factor: 1024 ** 5 },
        bit: { name: 'Bit (b)', factor: 0.125 },
      },
    },
    Energy: {
      base: 'J',
      units: {
        J: { name: 'Joule (J)', factor: 1 },
        kJ: { name: 'Kilojoule (kJ)', factor: 1000 },
        cal: { name: 'Calorie (cal)', factor: 4.184 },
        kcal: { name: 'Kilocalorie (kcal)', factor: 4184 },
        Wh: { name: 'Watt-hour (Wh)', factor: 3600 },
        kWh: { name: 'Kilowatt-hour (kWh)', factor: 3600000 },
        eV: { name: 'Electronvolt (eV)', factor: 1.602176634e-19 },
      },
    },
    Pressure: {
      base: 'Pa',
      units: {
        Pa: { name: 'Pascal (Pa)', factor: 1 },
        kPa: { name: 'Kilopascal (kPa)', factor: 1000 },
        bar: { name: 'Bar (bar)', factor: 100000 },
        atm: { name: 'Atmosphere (atm)', factor: 101325 },
        psi: { name: 'PSI (psi)', factor: 6894.757293168 },
        mmHg: { name: 'mmHg (Torr)', factor: 133.322387415 },
      },
    },
    Angle: {
      base: 'deg',
      units: {
        deg: { name: 'Degree (°)', factor: 1 },
        rad: { name: 'Radian (rad)', factor: 180 / Math.PI },
        grad: { name: 'Gradian (grad)', factor: 0.9 },
        arcmin: { name: 'Arcminute (′)', factor: 1 / 60 },
        arcsec: { name: 'Arcsecond (″)', factor: 1 / 3600 },
      },
    },
  };

  function convertUnit(value, category, fromUnit, toUnit) {
    if (!Number.isFinite(value)) return NaN;
    const cat = UNIT_CATEGORIES[category];
    if (!cat) throw new Error(`Unknown category: ${category}`);

    if (category === 'Temperature') {
      let celsius;
      if (fromUnit === 'C') celsius = value;
      else if (fromUnit === 'F') celsius = ((value - 32) * 5) / 9;
      else if (fromUnit === 'K') celsius = value - 273.15;
      else throw new Error('Invalid temperature unit');

      let out;
      if (toUnit === 'C') out = celsius;
      else if (toUnit === 'F') out = (celsius * 9) / 5 + 32;
      else if (toUnit === 'K') out = celsius + 273.15;
      else throw new Error('Invalid temperature unit');

      return cleanNumber(out);
    }

    const fromFactor = cat.units[fromUnit]?.factor;
    const toFactor = cat.units[toUnit]?.factor;
    if (!fromFactor || !toFactor) throw new Error('Invalid unit');

    return cleanNumber((value * fromFactor) / toFactor);
  }

  const api = { UNIT_CATEGORIES, convertUnit };
  root.OmniCalc = Object.assign(root.OmniCalc || {}, { Converter: api });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
