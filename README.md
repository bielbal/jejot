# jejot

Linguagem de programação **jejot**, feita para ser **fácil para iniciante**:
sintaxe familiar para quem vem do JavaScript, erros em português que
explicam como corrigir e tipagem **opcional e gradual** — você começa sem
nenhum tipo e anota o tipo depois do nome (estilo C#/PHP) só onde quiser segurança.

Interpretador completo em TypeScript, sem dependências. Roda no Node
(≥ 22.18) ou no Bun. Não precisa `npm install`.

## Como rodar

```bash
node bin/jejot examples/01-ola.jj   # executa um arquivo .jj
node bin/jejot                      # REPL interativo
node bin/jejot --help               # ajuda
npm test                            # testes automatizados
```

## Comece aqui (sem tipos, estilo JavaScript)

```jejot
let nome = "Biel"
console.log(`Olá, ${nome}!`)

function dobro(x) {
    x * 2
}

for (let i = 0; i < 3; i++) {
    print(i, dobro(i))
}
```

Exemplos numerados, do mais simples ao avançado:

| Arquivo | O que mostra |
| --- | --- |
| `examples/01-ola.jj` | `let`, `console.log`, template string |
| `examples/02-variaveis-e-condicoes.jj` | `const`, `if/else`, `+=`, `++` |
| `examples/03-lacos.jj` | `for x in lista`, `for` clássico do JS, `while` |
| `examples/04-funcoes.jj` | `function` e `fn` |
| `examples/05-structs.jj` | struct do esboço original + `export &ast` |
| `examples/06-fibonacci.jj` | recursão e arrays |
| `examples/07-tipos.jj` | tipagem opcional nome tipo |

## Sintaxe

### Variáveis

```jejot
let nome = "Biel"     // let, const e var funcionam
const pi = 3.14
let pontos = 10
pontos += 5
pontos++
```

### Funções

```jejot
fn soma(a, b) {           // ou: function soma(a, b) { ... }
    a + b                 // não existe return: a última expressão retorna
}
print(soma(2, 3))

fn fib(n) {               // if/else no fim devolve o ramo executado
    if n < 2 { n } else { fib(n - 1) + fib(n - 2) }
}
```

### Controle de fluxo

```jejot
if idade >= 18 {
    print("maior")
} else {
    print("menor")
}

for fruta in ["maçã", "banana"] { print(fruta) }
for n in 0..10 { print(n) }              // intervalo, fim exclusivo
for (let i = 0; i < 10; i++) { print(i) } // estilo JavaScript
while n < 3 { n++ }
// break e continue funcionam nos laços
```

### Structs

```jejot
struct ast {
    fileName string
    expressions array
}

export &ast

let programa = ast { fileName: "main.jj", expressions: ["print"] }
print(programa.fileName)
programa.fileName = "outro.jj"
```

### Arrays, strings e operadores

```jejot
let xs = [10, 20, 30]
xs[1] = 99
push(xs, 40)
print(xs, len(xs), xs[0])
print("Olá, " + "mundo")
print(`template: ${xs[0]}`)
```

- Aritméticos: `+ - * / %`, unário `-`, `++`/`--`
- Comparação: `== != < <= > >=`
- Lógicos: `&& || !`
- Atribuição: `= += -= *= /=`
- Comentários: `// linha` e `/* bloco */`; `;` é opcional.

### Funções nativas

`print(...)`, `console.log(...)`, `len(x)`, `push(xs, v)`, `pop(xs)`,
`str(x)`, `type(x)` e conversões `int()`, `float()`, `string()`, `bool()`.

## Tipagem opcional: nome tipo

Nada disso é obrigatório: sem tipo continua válido (`let x = 1`).
Quando você anota o tipo depois do nome, o valor é conferido em tempo de
execução, com erro didático:

```jejot
let idade int = 20
let altura float = 1.75
let nome string = "Biel"
let ativo bool = true
let apelido ?string = None        // opcional: pode ser None
let notas array<int> = [10, 9, 8] // genérico: array só de int

fn soma(a int, b int) int {
    a + b
}
fn mostrar(t string) void {    // não devolve nada
    print(t)
}
```

- Tipos base: `int`, `float`, `string`, `bool`, `array`, `void`
  (apelidos aceitos: `number`, `boolean`) e nome de struct, ex. `let p ast`.
- Opcional: `?` antes do tipo (estilo PHP) — `let apelido ?string = None`,
  campo `apelido ?string`, parâmetro `fn sauda(nome ?string)`.
  Sem valor, opcional vale `None`; parâmetro opcional pode ser omitido
  na chamada e campo opcional pode faltar na criação da struct.
  Usar um opcional que está `None` sem tratar dá erro didático:
  confira antes com `if apelido != None { ... }` (dentro do bloco o uso
  é liberado).
- Genéricos: `as array<int>`, `as array<array<string>>`, `as array<?int>`.
- Retorno: `as int` / `as void` depois dos parâmetros
  (a forma `-> int` também vale).
- Forma curta: o `#tipo` do esboço original continua aceito como alias
  (`let idade int = 20` é o mesmo que `let idade int = 20`).
- Conversão é **só explícita**: `int("42")`, `float("1.5")`, `string(7)`,
  `bool(1)`. Sem conversão automática escondida.

Se algo não bater, o erro explica como corrigir:

```
Erro na linha 1, coluna 1: tipo incorreto em variável 'idade': esperado int, recebido string. Dica: ajuste o valor, troque a anotação ou apague a anotação (ela é opcional). Para converter de propósito, use int(valor).
```

## Erros didáticos

Todo erro vem em português, com linha e coluna e uma dica:

```
Erro na linha 2, coluna 7: variável 'nomes' não declarada. Dica: você quis dizer 'nome'? Ou declare antes com let nomes = ...
```

## Estrutura do projeto

```
bin/jejot            executável da CLI
src/lexer.ts         analisador léxico
src/parser.ts        analisador sintático (gera a AST)
src/ast.ts           tipos da AST
src/interpreter.ts   interpretador (escopos, structs, checagem de tipos)
src/errors.ts        erros em português com linha/coluna
src/cli.ts           CLI + REPL
src/project.ts       configuração do projeto (objeto tipado, sem efeitos)
src/index.ts         API pública (executarFonte, analisar, ...)
examples/*.jj        exemplos numerados, do básico ao tipado
test/jejot.test.ts   testes (node:test)
```

## Usar como biblioteca

```ts
import { executarFonte } from "./src/index.ts";

executarFonte('print("oi")');
```
