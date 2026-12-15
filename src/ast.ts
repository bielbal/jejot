import type { Posicao } from "./errors.ts";

/** Anotação de tipo: forma principal `as int`, forma curta `#int` (esboço original). */
export type AnotacaoTipo = string;

export interface Programa {
  tipo: "programa";
  corpo: Declaracao[];
}

export type Declaracao =
  | DeclVariavel
  | DeclFuncao
  | DeclStruct
  | DeclExport
  | ComandoIf
  | ComandoWhile
  | ComandoFor
  | ComandoForClassico
  | ComandoBreak
  | ComandoContinue
  | ComandoBloco
  | ComandoExpressao;

interface Base {
  posicao: Posicao;
}

export interface DeclVariavel extends Base {
  tipo: "variavel";
  constante: boolean;
  nome: string;
  /** `let apelido? as string` — pode ficar sem valor (None). */
  opcional: boolean;
  anotacao: AnotacaoTipo | null;
  inicial: Expressao | null;
}

export interface Parametro {
  nome: string;
  opcional: boolean;
  anotacao: AnotacaoTipo | null;
  posicao: Posicao;
}

export interface DeclFuncao extends Base {
  tipo: "funcao";
  nome: string;
  parametros: Parametro[];
  retorno: AnotacaoTipo | null;
  corpo: Declaracao[];
}

export interface CampoStruct {
  nome: string;
  opcional: boolean;
  anotacao: AnotacaoTipo | null;
  posicao: Posicao;
}

export interface DeclStruct extends Base {
  tipo: "struct";
  nome: string;
  campos: CampoStruct[];
}

/** `export &nome` — marca um nome como exportado do módulo. */
export interface DeclExport extends Base {
  tipo: "export";
  nome: string;
}

export interface ComandoIf extends Base {
  tipo: "if";
  condicao: Expressao;
  entao: Declaracao[];
  senao: Declaracao[] | null;
}

export interface ComandoWhile extends Base {
  tipo: "while";
  condicao: Expressao;
  corpo: Declaracao[];
}

export interface ComandoFor extends Base {
  tipo: "for";
  variavel: string;
  iteravel: Expressao;
  corpo: Declaracao[];
}

/** `for (let i = 0; i < 10; i++) { ... }`, familiar pra quem vem do JavaScript. */
export interface ComandoForClassico extends Base {
  tipo: "for-classico";
  inicio: Declaracao | null;
  condicao: Expressao | null;
  passo: Expressao | null;
  corpo: Declaracao[];
}

export interface ComandoBreak extends Base {
  tipo: "break";
}

export interface ComandoContinue extends Base {
  tipo: "continue";
}

export interface ComandoBloco extends Base {
  tipo: "bloco";
  corpo: Declaracao[];
}

export interface ComandoExpressao extends Base {
  tipo: "expressao";
  expressao: Expressao;
}

export type Expressao =
  | ExprLiteral
  | ExprVariavel
  | ExprArray
  | ExprIntervalo
  | ExprUnaria
  | ExprBinaria
  | ExprLogica
  | ExprAtribuicao
  | ExprChamada
  | ExprIndice
  | ExprCampo
  | ExprInstancia
  | ExprTemplate
  | ExprIncremento;

export interface ExprLiteral extends Base {
  tipo: "literal";
  valor: number | string | boolean | null;
}

export interface ExprVariavel extends Base {
  tipo: "variavel";
  nome: string;
}

export interface ExprArray extends Base {
  tipo: "array";
  elementos: Expressao[];
}

/** Intervalo `inicio..fim` (fim exclusivo), usado no `for`. */
export interface ExprIntervalo extends Base {
  tipo: "intervalo";
  inicio: Expressao;
  fim: Expressao;
}

export interface ExprUnaria extends Base {
  tipo: "unaria";
  operador: "-" | "!";
  operando: Expressao;
}

export interface ExprBinaria extends Base {
  tipo: "binaria";
  operador: string;
  esquerda: Expressao;
  direita: Expressao;
}

export interface ExprLogica extends Base {
  tipo: "logica";
  operador: "&&" | "||";
  esquerda: Expressao;
  direita: Expressao;
}

export interface ExprAtribuicao extends Base {
  tipo: "atribuicao";
  alvo: Expressao;
  operador: "=" | "+=" | "-=" | "*=" | "/=";
  valor: Expressao;
}

export interface ExprChamada extends Base {
  tipo: "chamada";
  funcao: Expressao;
  argumentos: Expressao[];
}

export interface ExprIndice extends Base {
  tipo: "indice";
  objeto: Expressao;
  indice: Expressao;
}

export interface ExprCampo extends Base {
  tipo: "campo";
  objeto: Expressao;
  campo: string;
}

/** Template string: `` `oi ${nome}` ``. */
export interface ExprTemplate extends Base {
  tipo: "template";
  partes: string[];
  expressoes: Expressao[];
}

/** `i++`, `i--`, `++i`, `--i`. */
export interface ExprIncremento extends Base {
  tipo: "incremento";
  alvo: Expressao;
  delta: 1 | -1;
  prefixo: boolean;
}

export interface ExprInstancia extends Base {
  tipo: "instancia";
  struct: string;
  campos: { nome: string; valor: Expressao; posicao: Posicao }[];
}
