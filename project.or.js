import fs from 'fs/promises';

export const Project = {
    name: 'Jejot',
    language: 'jejot',
    version: '>= 0.0.1',
    input: './src/**/*.cs',
    output: 'bin',
    extensions: [
        { extname: '.jj', language: 'jejot' },
        { extname: '.cs', language: 'chsarp', native: false },
        { extname: '.ts', language: 'typescript', native: false },
        { extname: '.js', aliases: ['.mjs', '.cjs'], language: 'javascript', native: false },
        { extname: '.html', aliases: ['.htm'], language: 'html', native: false },
        { extname: '.css', language: 'css', native: false },
    ],
    packages: [
        { name: 'jejot-interpreter', version: '0.0.1', path: './src/interpreter' },
        { name: 'jejot-compiler', version: '0.0.1', path: './src/compiler' },
        { name: 'jejot-typing', version: '0.0.1', path: './src/typing' },
        { name: 'jejot', version: '0.0.1', path: './bin/jejot' } 
    ],
    modules: [
        { name: 'json' },
        { name: 'date' },
        { name: 'http' },
        { name: 'filesystem' },
        { name: 'math' }
    ],
    author: 'bielbal'
}
export const ProjectJson = JSON.stringify(Project, false, 4);

console.log(ProjectJson)

try {
    await fs.writeFile('project.json', ProjectJson, 'utf8')
    console.clear()
    console.log('"project.json" gerado com sucesso.')
} catch (error) {
    console.clear()
    console.log('Erro ao gerar o arquivo "project.json", \n', error)
}