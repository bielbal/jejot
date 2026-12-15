export interface Posicao {
  linha: number;
  coluna: number;
}

export class ErroJejot extends Error {
  readonly posicao: Posicao | null;

  constructor(mensagem: string, posicao: Posicao | null = null) {
    super(
      posicao
        ? `Erro na linha ${posicao.linha}, coluna ${posicao.coluna}: ${mensagem}`
        : `Erro: ${mensagem}`,
    );
    this.name = "ErroJejot";
    this.posicao = posicao;
  }
}
