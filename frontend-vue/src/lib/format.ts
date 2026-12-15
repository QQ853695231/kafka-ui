export function formatBytes(bytes?: number | null, digits = 1): string {
  if (bytes === null || bytes === undefined || Number.isNaN(bytes)) return 'n/a';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(digits)} ${units[unit]}`;
}

export function formatNumber(value?: number | null): string {
  if (value === null || value === undefined) return 'n/a';
  return new Intl.NumberFormat('en-US').format(value);
}
