import crypto from 'node:crypto'

export const randomState = () => {
  const buf = crypto.getRandomValues(new Uint8Array(32))
  const arr = []
  for (let i = 0, len = buf.length; i < len; i++) {
    arr.push(String.fromCharCode(buf[i]))
  }
  return btoa(arr.join('')).replace(
    /=|\/|\+/g,
    (m) =>
      ({
        '=': '',
        '/': '_',
        '+': '-',
      })[m] ?? m,
  )
}
