import { analisar } from "./parser.ts";
import { Interpretador, type OpcoesInterpretador, type Valor } from "./interpreter.ts";

export { analisar } from "./parser.ts";
export { tokenizar } from "./lexer.ts";
export { Interpretador, formatar, nomeDoTipo, combinaComTipo } from "./interpreter.ts";
export { ErroJejot } from "./errors.ts";
export type { Programa, Declaracao, Expressao } from "./ast.ts";
export type { Valor, OpcoesInterpretador } from "./interpreter.ts";
export { Project } from "./project.ts";

/** Atalho: analisa e executa código-fonte jejot de uma vez. */
export function executarFonte(fonte: string, opcoes: OpcoesInterpretador = {}): Valor {
  return new Interpretador(opcoes).executar(analisar(fonte));
}
