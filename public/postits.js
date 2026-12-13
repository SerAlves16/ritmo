// Manter a paleta e a distribuição iguais a mobile/postits.js.
// Ficheiro público para ser incluído no deployment Vercel.
export const paperColors = ['#AFE5F4', '#DBB7F4', '#E4F4FA', '#FFC4DF', '#FFEB9E', '#C6EDAC', '#D8E7FF'];

export function paperFor(date) {
  let seed = 2166136261;
  for (const char of date) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619) >>> 0;
  const next = () => {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  };
  return {
    color: paperColors[Math.floor(next() * paperColors.length)],
    rotation: Number((next() * 2.4 - 1.2).toFixed(2)),
    x: Number((next() * 1.6 - .8).toFixed(2)),
    y: Number((next() * 2 - 1).toFixed(2)),
  };
}
