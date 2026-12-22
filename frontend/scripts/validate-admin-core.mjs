import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import ts from 'typescript'

// Transpile the admin core (pure TypeScript, no React) next to each other so relative imports resolve.
const dir = await mkdtemp(join(tmpdir(), 'pishran-admin-'))
try {
  for (const name of ['types', 'passwords', 'policies', 'accountKernel']) {
    const src = await readFile(new URL(`../src/core/admin/${name}.ts`, import.meta.url), 'utf8')
    const js = ts.transpileModule(src, { compilerOptions: { target: 'ES2022', module: 'ES2022' } }).outputText
      .replace(/from '\.\/(\w+)'/g, "from './$1.mjs'")
    await writeFile(join(dir, `${name}.mjs`), js)
  }
  const P = await import(pathToFileURL(join(dir, 'passwords.mjs')).href)
  const R = await import(pathToFileURL(join(dir, 'policies.mjs')).href)
  const K = await import(pathToFileURL(join(dir, 'accountKernel.mjs')).href)

  const memory = () => {
    const map = new Map()
    return {
      map,
      async get(key) { return map.has(key) ? structuredClone(map.get(key)) : undefined },
      async set(key, value) { map.set(key, structuredClone(value)) },
      async remove(key) { map.delete(key) },
    }
  }
  const rejects = async (promise, code) => {
    try { await promise } catch (error) { assert.equal(error.code, code, `expected ${code}, got ${error.code}: ${error.message}`); return }
    assert.fail(`expected rejection ${code}`)
  }

  /* ---------------- passwords ---------------- */
  assert.equal(P.checkPasswordStrength('abc1'), 'too-short')
  assert.equal(P.checkPasswordStrength('12345678'), 'needs-letter')
  assert.equal(P.checkPasswordStrength('abcdefgh'), 'needs-digit')
  assert.equal(P.checkPasswordStrength('Passw0rdX1', 'someone'), null)
  assert.equal(P.checkPasswordStrength('admin1234', 'ADMIN1234'), 'same-as-username')
  assert.equal(P.checkPasswordStrength('رمزعبور123'), null, 'Persian letters count as letters')
  const salt = P.randomHex(16)
  assert.equal(salt.length, 32)
  const h1 = await P.hashPassword('Passw0rdX1', salt, 1000)
  assert.equal(h1, await P.hashPassword('Passw0rdX1', salt, 1000))
  assert.notEqual(h1, await P.hashPassword('Passw0rdX2', salt, 1000))
  assert.notEqual(h1, await P.hashPassword('Passw0rdX1', P.randomHex(16), 1000))
  assert.equal(P.safeEqual('ab', 'ab'), true); assert.equal(P.safeEqual('ab', 'ac'), false); assert.equal(P.safeEqual('ab', 'abc'), false)

  /* ---------------- policies ---------------- */
  assert.equal(R.roleCan('admin', 'users', 'delete'), true)
  assert.equal(R.roleCan('admin', 'anything', 'edit'), true)
  assert.equal(R.roleCan('analyst', 'projects', 'delete'), true)
  assert.equal(R.roleCan('analyst', 'ranking', 'create'), true)
  assert.equal(R.roleCan('analyst', 'users', 'list'), false, 'analysts cannot manage users')
  assert.equal(R.roleCan('viewer', 'dashboard', 'list'), true)
  assert.equal(R.roleCan('viewer', 'projects', 'list'), false)
  assert.equal(R.roleCan('viewer', 'ranking', 'edit'), false)
  assert.deepEqual(R.visibleResources('viewer').map(r => r.name), ['dashboard', 'guide'])
  assert.ok(R.visibleResources('admin').some(r => r.name === 'users'))
  assert.ok(!R.visibleResources('analyst').some(r => r.name === 'users'))
  assert.ok(!R.visibleResources('admin').some(r => r.hideInMenu), 'hidden resources never appear in the menu')
  for (const resource of R.RESOURCES) assert.ok(resource.label.fa && resource.label.en, `bilingual label for ${resource.name}`)
  const names = R.RESOURCES.map(r => r.name); assert.equal(new Set(names).size, names.length)
  const acp = R.createAccessControlProvider(async () => 'viewer')
  assert.deepEqual(await acp.can({ resource: 'dashboard', action: 'list' }), { can: true })
  const denied = await acp.can({ resource: 'users', action: 'list' }); assert.equal(denied.can, false); assert.ok(denied.reason)
  assert.equal((await R.createAccessControlProvider(async () => null).can({ resource: 'dashboard', action: 'list' })).can, false)

  /* ---------------- account kernel ---------------- */
  let clock = 1_800_000_000_000
  const kv = memory()
  const kernel = K.createAccountKernel(kv, () => clock)
  const auth = K.createAuthProvider(kernel)

  assert.equal(await kernel.getMode(), 'open')
  const open = await kernel.identity()
  assert.equal(open.role, 'admin'); assert.equal(open.implicit, true)
  assert.deepEqual(await auth.check(), { authenticated: true })

  await rejects(kernel.enableProtection({ username: 'ad', displayName: 'x', password: 'Passw0rdX1' }), 'invalid-username')
  await rejects(kernel.enableProtection({ username: 'admin1', displayName: 'x', password: 'short1' }), 'too-short')
  assert.equal(await kernel.getMode(), 'open', 'a failed enable leaves the app open')

  const admin = await kernel.enableProtection({ username: ' Admin1 ', displayName: 'مدیر', password: 'Passw0rdX1' })
  assert.equal(admin.username, 'admin1', 'usernames are trimmed and lower-cased'); assert.equal(admin.role, 'admin')
  assert.equal('passwordHash' in admin, false); assert.equal('salt' in admin, false)
  assert.equal(await kernel.getMode(), 'protected')
  assert.equal((await kernel.identity()).username, 'admin1')
  assert.equal(JSON.stringify(await kernel.listUsers()).includes('passwordHash'), false, 'hashes never reach the UI')
  const stored = (await kv.get(K.USERS_KEY))[0]
  assert.ok(stored.passwordHash.length === 64 && stored.iterations >= 100000 && stored.passwordHash !== 'Passw0rdX1')

  // users
  await rejects(kernel.createUser({ username: 'ADMIN1', displayName: 'dup', role: 'analyst', password: 'Passw0rdX1' }), 'duplicate-username')
  await rejects(kernel.createUser({ username: 'bob', displayName: 'b', role: 'root', password: 'Passw0rdX1' }), 'invalid-role')
  const bob = await kernel.createUser({ username: 'bob', displayName: 'باب', role: 'analyst', password: 'Bobpass123' })
  assert.equal(bob.active, true)

  // sign-in / sign-out
  await kernel.signOut()
  assert.equal(await kernel.identity(), null)
  assert.equal((await auth.check()).authenticated, false)
  assert.equal((await auth.check()).redirectTo, '/login')
  assert.equal((await auth.login({ username: 'bob', password: 'wrong' })).success, false)
  const wrongUser = await auth.login({ username: 'nobody', password: 'Bobpass123' })
  assert.equal(wrongUser.error.name, 'bad-credentials', 'unknown user and wrong password are indistinguishable')
  assert.equal((await auth.login({ username: 'BOB', password: 'Bobpass123' })).success, true)
  assert.equal((await auth.getIdentity()).role, 'analyst')
  assert.deepEqual(await auth.getPermissions(), ['analyst'])
  assert.ok((await kernel.listUsers()).find(u => u.username === 'bob').lastLoginAt)

  // lockout: five failures lock the username for five minutes, then it unlocks
  await auth.logout()
  for (let i = 0; i < 5; i += 1) assert.equal((await auth.login({ username: 'bob', password: 'nope' + i })).error.name, 'bad-credentials')
  const locked = await auth.login({ username: 'bob', password: 'Bobpass123' })
  assert.equal(locked.success, false); assert.equal(locked.error.name, 'locked', 'even the right password is refused while locked')
  clock += 5 * 60_000 + 1
  assert.equal((await auth.login({ username: 'bob', password: 'Bobpass123' })).success, true)

  // session expiry
  clock += 12 * 3600_000 + 1
  assert.equal(await kernel.identity(), null, 'a 12-hour session expires')

  // own password
  await auth.login({ username: 'bob', password: 'Bobpass123' })
  assert.equal((await auth.updatePassword({ currentPassword: 'wrongwrong1', password: 'NewPass1234' })).error.name, 'bad-credentials')
  assert.equal((await auth.updatePassword({ currentPassword: 'Bobpass123', password: 'weak' })).success, false)
  assert.equal((await auth.updatePassword({ currentPassword: 'Bobpass123', password: 'NewPass1234' })).success, true)
  await auth.logout()
  assert.equal((await auth.login({ username: 'bob', password: 'Bobpass123' })).success, false)
  assert.equal((await auth.login({ username: 'bob', password: 'NewPass1234' })).success, true)

  // last-admin protection
  const adminId = admin.id
  await rejects(kernel.updateUser(adminId, { role: 'analyst' }), 'last-admin')
  await rejects(kernel.updateUser(adminId, { active: false }), 'last-admin')
  await rejects(kernel.deleteUser(adminId), 'last-admin')
  const second = await kernel.createUser({ username: 'admin2', displayName: 'مدیر دوم', role: 'admin', password: 'Admin2pass9' })
  await kernel.updateUser(adminId, { role: 'viewer' })
  await rejects(kernel.updateUser(second.id, { active: false }), 'last-admin')

  // deactivated users lose their session and cannot sign in
  await kernel.updateUser(bob.id, { active: false })
  assert.equal(await kernel.identity(), null)
  assert.equal((await auth.login({ username: 'bob', password: 'NewPass1234' })).success, false)
  await kernel.updateUser(bob.id, { active: true, password: 'ThirdPass99' })
  assert.equal((await auth.login({ username: 'bob', password: 'ThirdPass99' })).success, true)
  await kernel.deleteUser(bob.id)
  assert.equal(await kernel.identity(), null, 'deleting the signed-in user ends the session')

  // protected mode without any active admin must never lock the app
  const kv2 = memory(); const k2 = K.createAccountKernel(kv2, () => clock)
  await kv2.set(K.MODE_KEY, 'protected')
  assert.equal(await k2.getMode(), 'open')
  await kernel.disableProtection(); assert.equal(await kernel.getMode(), 'open')
  assert.equal((await kernel.listUsers()).length, 2, 'accounts survive a switch-off')
  await kernel.resumeProtection(); assert.equal(await kernel.getMode(), 'protected')
  await rejects(k2.resumeProtection(), 'no-admin')

  // escape hatch
  await kernel.eraseAccounts()
  assert.equal(await kernel.getMode(), 'open'); assert.equal((await kernel.listUsers()).length, 0)

  /* ---------------- data provider ---------------- */
  const rows = Array.from({ length: 25 }, (_, i) => ({ id: String(i + 1), name: `پروژه ${i + 1}`, capacity: (i % 5) * 100, city: i % 2 ? 'کاشان' : 'اهواز', nested: { n: i } }))
  const dp = K.createDataProvider({ things: { list: async () => rows, remove: async id => { rows.splice(rows.findIndex(r => r.id === id), 1) } } })
  const page2 = await dp.getList({ resource: 'things', pagination: { current: 2, pageSize: 10 } })
  assert.equal(page2.total, 25); assert.equal(page2.data.length, 10); assert.equal(page2.data[0].id, '11')
  assert.equal((await dp.getList({ resource: 'things', pagination: { current: 3, pageSize: 10 } })).data.length, 5)
  assert.equal((await dp.getList({ resource: 'things', filters: [{ field: 'city', operator: 'eq', value: 'کاشان' }] })).total, 12)
  assert.equal((await dp.getList({ resource: 'things', filters: [{ field: 'name', operator: 'contains', value: ' 2' }] })).total, 7)
  assert.equal((await dp.getList({ resource: 'things', filters: [{ field: 'capacity', operator: 'gte', value: 300 }] })).total, 10)
  assert.equal((await dp.getList({ resource: 'things', filters: [{ field: 'city', operator: 'eq', value: '' }] })).total, 25, 'empty filter values are ignored')
  assert.equal((await dp.getList({ resource: 'things', filters: [{ field: 'city', operator: 'in', value: ['کاشان'] }, { field: 'capacity', operator: 'lte', value: 100 }] })).total, 5)
  const sorted = await dp.getList({ resource: 'things', sorters: [{ field: 'capacity', order: 'desc' }, { field: 'nested.n', order: 'asc' }], pagination: { current: 1, pageSize: 3 } })
  assert.deepEqual(sorted.data.map(r => r.id), ['5', '10', '15'])
  assert.equal((await dp.getOne({ resource: 'things', id: '7' })).data.name, 'پروژه 7')
  assert.equal((await dp.getMany({ resource: 'things', ids: ['1', '2', '99'] })).data.length, 2)
  await dp.deleteOne({ resource: 'things', id: '1' }); assert.equal(rows.length, 24)
  await assert.rejects(dp.getOne({ resource: 'things', id: 'zzz' }), /یافت نشد/)
  await assert.rejects(dp.getList({ resource: 'nope' }), /Unknown resource/)
  await assert.rejects(dp.create({ resource: 'things', variables: {} }), /not supported/)

  // users through the data provider
  const kv3 = memory(); const k3 = K.createAccountKernel(kv3, () => clock)
  await k3.enableProtection({ username: 'root1', displayName: 'ریشه', password: 'Rootpass123' })
  const udp = K.createDataProvider({ users: K.usersAdapter(k3) })
  await udp.create({ resource: 'users', variables: { username: 'zed', displayName: 'زد', role: 'viewer', password: 'Zedpass1234' } })
  const list = await udp.getList({ resource: 'users', filters: [{ field: 'role', operator: 'eq', value: 'viewer' }] })
  assert.equal(list.total, 1); assert.equal('passwordHash' in list.data[0], false)
  await assert.rejects(udp.deleteOne({ resource: 'users', id: (await k3.listUsers()).find(u => u.username === 'root1').id }), /administrator/i)

  // localizeMessage
  assert.equal(K.localizeMessage('سلام / Hello', 'fa'), 'سلام'); assert.equal(K.localizeMessage('سلام / Hello', 'en'), 'Hello'); assert.equal(K.localizeMessage('plain', 'fa'), 'plain')

  /* ---------------- accounts stay on the device ---------------- */
  const store = await readFile(new URL('../src/core/storage/localStore.ts', import.meta.url), 'utf8')
  assert.match(store, /isDeviceLocalKey\(key: string\)[\s\S]{0,80}startsWith\('admin:'\)/)
  assert.match(store, /exportAll[\s\S]{0,400}!isDeviceLocalKey\(record\.key\)/, 'backups exclude accounts')
  assert.match(store, /replaceAll[\s\S]{0,900}incomingRecords\.filter\(record => !isDeviceLocalKey/, 'a restore ignores planted accounts')
  assert.match(store, /replaceAll[\s\S]{0,900}keptLocal/, 'a restore keeps the accounts that exist')
  for (const key of [K.USERS_KEY, K.MODE_KEY, K.SESSION_KEY, K.ATTEMPTS_KEY]) assert.ok(key.startsWith('admin:'), key)

  console.log('PASS: admin core — hashing, roles/permissions, auth provider, lockout, sessions, last-admin rule, data provider, backup isolation')
} finally {
  await rm(dir, { recursive: true, force: true })
}
