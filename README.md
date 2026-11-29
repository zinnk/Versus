# Balanceador de Times

Site estático (HTML + CSS + JS) para sortear times equilibrados pelo ranking dos jogadores.

## Publicar no GitHub Pages
1. Crie um repositório e envie `index.html`, `style.css`, `app.js` e `jogadores.json` para a raiz.
2. Em **Settings → Pages**, escolha *Deploy from a branch*, branch `main`, pasta `/ (root)`.
3. O site fica em `https://SEU-USUARIO.github.io/NOME-DO-REPO/`.

## Formato do `jogadores.json`
```json
{
  "tamanhoTime": 5,
  "jogadores": [
    { "nome": "Zinnk",
      "ranking": 10,
      "posicao": "",
      "foto": "https://i.imgur.com/7aHiaoK.png" }
  ]
}
```
- `ranking`: número; **quanto maior, melhor**.
- `posicao`: texto livre (o sistema tenta dividir posições iguais entre os times).
- `foto`: link direto da imagem. Se o link falhar, aparecem as iniciais.

## Como funciona o balanceamento
- Testa todas as divisões possíveis (até 22 jogadores) e dá uma nota para cada uma: diferença de pontos, posições repetidas no mesmo time, os 2 melhores juntos, e a metade mais forte concentrada num lado.
- Sorteia entre as melhores divisões. O controle **Variedade** define quanta folga é aceita (0 = só as mais exatas).
- Quem ficou na reserva no sorteio anterior tem prioridade para jogar no próximo.
- **Saiu**: o jogador sai da partida e entra o reserva que deixa o jogo mais equilibrado. Se precisar, 2 jogadores trocam de time.

## Editar jogadores
A aba **Editar jogadores** salva no navegador (localStorage). Para publicar a lista para todo mundo, clique em **Baixar jogadores.json** e substitua o arquivo no repositório.
