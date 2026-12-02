/** Zonas horarias que se ofrecen (las de Argentina primero; la API acepta cualquier IANA). */
const zones = [
  'America/Argentina/Buenos_Aires',
  'America/Argentina/Cordoba',
  'America/Argentina/Mendoza',
  'America/Argentina/Salta',
  'America/Argentina/Tucuman',
  'America/Argentina/Ushuaia',
  'America/Montevideo',
  'America/Santiago',
  'America/Asuncion',
  'America/Sao_Paulo',
  'America/Bogota',
  'America/Lima',
  'America/Mexico_City',
  'Europe/Madrid',
];

export const timezoneOptions = zones.map((zone) => ({
  value: zone,
  label: zone.replace('America/', '').replaceAll('_', ' '),
}));
