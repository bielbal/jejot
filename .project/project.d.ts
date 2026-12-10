export interface ProjectConfig {
  _stack: string[];
  name: string;
  language: string;
  version: string;
  input: string;
  output: string;
  extensions: {
    extname: string;
    language: string;
    native?: boolean;
    aliases?: string[];
  }[];
  packages: {
    name: string;
    version: string;
    path: string;
  }[];
  modules: {
    name: string;
  }[];
  author: string;
}
