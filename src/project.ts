/**
 * Configuração do projeto jejot.
 *
 * Substitui os antigos project.js/project.or.js: é só um objeto tipado,
 * sem efeitos colaterais na importação (nada é gerado nem impresso).
 */
export interface ProjectConfig {
  name: string;
  language: string;
  version: string;
  extensions: { extname: string; language: string }[];
  author: string;
}

export const Project: ProjectConfig = {
  name: "Jejot",
  language: "jejot",
  version: "0.1.0",
  extensions: [
    { extname: ".jj", language: "jejot" },
    { extname: ".ts", language: "typescript" },
  ],
  author: "bielbal",
};
