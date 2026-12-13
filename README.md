# KAIU — Mandou, KAIU.

Protótipo funcional e clicável (mobile-first, largura máxima `420px`) de uma carteira digital fintech pensada para o mercado informal em Angola — em Português de Angola, valores em Kwanza (`Kz`) e persistência local em `localStorage`.

## Funcionalidades principais
- **Splash & Onboarding** em 3 ecrãs + registo rápido apenas com número `+244` e PIN de 4 dígitos
- **Início** com Saldo Principal (`84.500 Kz`), **Bolso Offline** (`12.000 Kz`), indicador de ligação (*Online / Sem dados / Offline*) e atalhos grandes
- **Enviar dinheiro** com verificação do nome do destinatário antes do PIN e ecrã **KAIU!** com animação de moeda a cair e confirmação por voz
- **Receber** com código QR SVG dinâmico e valor editável
- **Pagar comerciante** com simulação de leitura de QR
- **Agentes perto de mim** (Mercado dos Congolenses, Zango, Kikolo, Cazenga) com fluxos de Depositar e Levantar
- **Grupos (Kixikila digital)** — *Kixikila das Mamãs do Congolenses* (10 membros, `10.000 Kz/semana`)
- **Cartão Virtual em Dólares (USD)** para compras online (Shein, Netflix, anúncios)
- **Histórico** com selo **Offline** e comprovativo falado
- **Modo USSD (`*404#`)** completo em **Perfil → Simular telemóvel sem internet**

## Executar localmente
```bash
npm install
npm run dev
```
