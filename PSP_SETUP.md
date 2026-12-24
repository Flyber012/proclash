# Configurar a ISO de PSP no Render

Os botões de partida do ProClash abrem a configuração, sorteiam o adversário e passam o confronto para Pro Evolution Soccer 2012 PSP. O PPSSPP recebe a ISO em `/psp.iso` e usa espanhol. Quando há um estado salvo, o jogo abre em tela cheia e oculta a barra do emulador.

## Criar o estado inicial da partida

O emulador abre uma partida salva automaticamente quando `PROCLASH_PSP_STATE_URL` está configurada. Sem esse estado, a tela normal mantém a barra para permitir navegar pelo PES. Para preparar o estado, abra `/psp.html?setup=1`, navegue até a partida rápida estar configurada e use **Save State** na barra do EmulatorJS. Coloque o arquivo salvo em `PSP que quero colocar/PPSSPP_STATE/quick-match.state` para teste local. Para o Render, envie esse arquivo ao R2 e defina `PROCLASH_PSP_STATE_URL` com a URL pública do objeto.

Sem esse arquivo, o jogo abre na tela inicial do PES.

## Enviar a ISO para o R2

O objeto usado no bucket `proclash-iso` é `bomba-psp.iso`, com 1.805.778.944 bytes. A ISO foi verificada como PSP e identifica `Pro Evolution Soccer 2012`, serial `ULUS10586`. O save e as texturas `LUCAS004` do arquivo anterior não são carregados porque pertencem a outro ID de jogo.

## Apontar o Render para o objeto

1. O Dockerfile já define `PROCLASH_PSP_ISO_URL` para o objeto publicado. Um deploy do GitHub aplica esse padrão automaticamente, salvo se o serviço tiver um valor explícito no painel.
2. Se houver uma URL antiga no Render, abra **Environment** e atualize `PROCLASH_PSP_ISO_URL` para `https://pub-6856496d7d524a94ab080cc1f490f83b.r2.dev/bomba-psp.iso`.
3. Selecione **Save, rebuild, and deploy**. Depois, `https://SEU-SERVICO.onrender.com/psp.iso` deve responder com a ISO e aceitar pedidos de faixa.
4. Abra o ProClash, escolha partida normal ou pênaltis, sorteie o adversário e abra o PSP. O EmulatorJS busca o core na primeira abertura.

O bucket está usando o domínio público `r2.dev`, que a Cloudflare limita para desenvolvimento. Para tráfego de produção, troque os valores por um domínio personalizado do bucket.

## Limite atual da migração

O PPSSPP via EmulatorJS inicia a ISO e fornece controles para celular. O confronto sorteado aparece na tela PSP. A ISO abre no menu próprio do jogo; a confirmação automática dos times ainda precisa ser mapeada para esta versão. Placar e liquidação de apostas do ProClash não são atualizados automaticamente.
