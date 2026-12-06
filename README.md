# Arco do Vale

Jogo de arco e flecha em primeira pessoa, com seis fases. Segure para puxar, mire e solte. A distância e o vento afetam cada disparo. No iPhone, a mira por movimento pode ser ativada nas configurações. No computador, use mouse ou setas e Espaço.

[Jogar no GitHub Pages](https://100ratings.github.io/arco-do-vale/)

O progresso e o som ficam salvos localmente. O site verifica a versão em um carregamento novo. Para publicar uma atualização web, altere a versão em `version.json`, `game.js`, `sw.js` e nas URLs de recursos em `index.html` no mesmo commit.

O workflow IPA iOS compila a camada nativa ARM64 em macOS. O artefato é empacotado com assinatura ad hoc local e precisa ser assinado para o aparelho pelo método de instalação escolhido. A IPA abre o endereço publicado em um WKWebView em paisagem, com uma cópia inicial para contingência offline. O aplicativo armazena o progresso nativamente entre as duas origens.
