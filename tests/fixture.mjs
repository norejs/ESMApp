import { execFile } from 'node:child_process'
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'

export const exec = promisify(execFile)
export const repo = fileURLToPath(new URL('../', import.meta.url))

export async function packedCatalog() {
  const temp = await mkdtemp(resolve(tmpdir(), 'esmapp-acceptance-'))
  const output = resolve(temp, 'archives')
  await mkdir(output)
  try {
    const packed = await exec('npm', ['pack', '--json', '--pack-destination', output,
      '--workspace', '@norejs/esmapp-contract', '--workspace', '@norejs/esmapp', '--workspace', '@norejs/esmapp-build',
    ], { cwd: repo })
    const tarballs = JSON.parse(packed.stdout)
    const pathFor = name => resolve(output, tarballs.find(archive => archive.name === name).filename)
    const dir = resolve(temp, 'catalog')
    const bootstrap = resolve(temp, 'bootstrap')
    await mkdir(bootstrap)
    await exec('npm', ['install', '--prefer-offline', '--no-audit', '--no-fund',
      ...tarballs.map(archive => resolve(output, archive.filename)),
    ], { cwd: bootstrap })
    await exec(resolve(bootstrap, 'node_modules/.bin/esmapp'), ['init', dir, '--template', 'catalog'], { cwd: temp })
    const pkg = JSON.parse(await readFile(resolve(dir, 'package.json'), 'utf8'))
    for (const section of [pkg.dependencies, pkg.devDependencies]) {
      for (const name of Object.keys(section)) {
        if (name.startsWith('@norejs/')) section[name] = 'file:' + pathFor(name)
      }
    }
    await writeFile(resolve(dir, 'package.json'), JSON.stringify(pkg, null, 2))
    await exec('npm', ['install', '--prefer-offline', '--no-audit', '--no-fund'], { cwd: dir })
    const cli = resolve(dir, 'node_modules/.bin/esmapp')
    await exec(cli, ['build'], { cwd: dir })
    await exec(cli, ['check'], { cwd: dir })
    return { dir, cli, output, tarballs, cleanup: () => rm(temp, { recursive: true, force: true }) }
  } catch (error) {
    await rm(temp, { recursive: true, force: true })
    throw error
  }
}
