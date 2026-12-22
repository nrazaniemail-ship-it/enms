import assert from 'node:assert/strict'
import { readFile, access } from 'node:fs/promises'

const files = [
  'native/android/res/drawable/ic_launcher_background.xml',
  'native/android/res/mipmap-anydpi/ic_launcher.xml',
  'native/android/res/mipmap-anydpi/ic_launcher_round.xml',
  'native/android/res/mipmap-anydpi-v26/ic_launcher.xml',
  'native/android/res/mipmap-anydpi-v26/ic_launcher_round.xml',
]
for (const density of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
  for (const file of [`mipmap-${density}/ic_launcher.png`, `mipmap-${density}/ic_launcher_round.png`, `drawable-${density}/ic_launcher_foreground.png`])
    files.push('native/android/res/' + file)
}
for (const file of files) await access(new URL('../' + file, import.meta.url))

const background = await readFile(new URL('../native/android/res/drawable/ic_launcher_background.xml', import.meta.url), 'utf8')
const workflow = await readFile(new URL('../../.github/workflows/build-android.yml', import.meta.url), 'utf8')
assert.ok(background.includes('#FFFFFF'),
  'Android launcher background must be the white tile of the Pishran gear icon')
for (const density of ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi']) {
  const png = await readFile(new URL(`../native/android/res/drawable-${density}/ic_launcher_foreground.png`, import.meta.url))
  assert.equal(png.subarray(1, 4).toString(), 'PNG', 'Adaptive launcher foreground must be a PNG')
}
assert.ok(workflow.includes('rm -rf android/app/src/main/res/mipmap-*') &&
  workflow.includes('cp -R native/android/res/. android/app/src/main/res/'),
  'The manual Capacitor Android build must install the committed launcher resources after cap sync')
console.log('Android launcher icon resources validated')
