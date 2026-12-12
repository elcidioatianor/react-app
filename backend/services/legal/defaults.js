/**
 * Textos base (versão 1.0) dos documentos legais. São carregados na base de dados na primeira
 * execução; a partir daí a equipa edita e publica novas versões em Admin → Documentos legais.
 *
 * Formato: "## Título", "### Subtítulo", parágrafos separados por linha em branco, listas com "- ",
 * **negrito**. Variáveis {{empresa}}, {{nuit}}, {{morada}}, {{email}}, {{telefone}}, {{site}} são
 * preenchidas com os dados da empresa (Admin → Definições → Empresa).
 *
 * IMPORTANTE: modelos preparados com base na legislação moçambicana; devem ser revistos por um
 * advogado inscrito na Ordem dos Advogados de Moçambique antes do lançamento comercial.
 */

const terms = `## 1. Quem somos

A plataforma DUBANING ({{site}}) é explorada por **{{empresa}}**, NUIT {{nuit}}, com sede em {{morada}} ("DUBANING" ou "nós"). Contacto: {{email}} · {{telefone}}.

A DUBANING é um mercado electrónico (marketplace) que liga compradores a vendedores independentes e a parceiros de entrega em Moçambique. Salvo indicação expressa, a DUBANING **não é a vendedora** dos produtos anunciados: o contrato de compra e venda é celebrado entre o comprador e o vendedor.

## 2. Aceitação e lei aplicável

Ao criar uma conta ou utilizar a plataforma, o utilizador declara ter lido e aceite estes Termos e a Política de Privacidade. A aceitação electrónica tem o mesmo valor que uma assinatura escrita, nos termos da Lei n.º 3/2017, de 9 de Janeiro (Lei das Transacções Electrónicas).

Aplicam-se a lei moçambicana e, nas relações com consumidores, a Lei n.º 22/2009, de 28 de Setembro (Lei de Defesa do Consumidor).

## 3. Conta de utilizador

- A conta é pessoal e intransmissível, associada a um número de telemóvel moçambicano confirmado por SMS.
- O utilizador deve ter pelo menos 18 anos ou agir com autorização do seu representante legal.
- Os dados indicados devem ser verdadeiros e actualizados.
- O utilizador é responsável pela confidencialidade da senha e dos códigos recebidos por SMS. A DUBANING **nunca** pede a senha ou códigos por telefone, SMS ou WhatsApp.
- Podemos suspender contas usadas para fraude, abuso ou violação destes Termos, informando o titular sempre que a lei o permita.

## 4. Compras

- Os preços são apresentados em Meticais (MZN) e são finais, incluindo impostos quando aplicáveis. Os portes são indicados antes da confirmação do pedido.
- O pedido só fica confirmado depois do pagamento (ou, no pagamento na entrega, depois da aceitação pelo vendedor).
- O vendedor é responsável pela descrição, qualidade, garantia legal e emissão do documento fiscal da venda.
- O comprador recebe no seu painel os documentos do pedido (fatura-recibo ou recibo) com código de verificação.

## 5. Pagamentos e protecção do comprador

- Os pagamentos por M-Pesa, e-Mola, mKesh ou transferência bancária são recebidos pela DUBANING por conta do vendedor e **retidos até à entrega** do pedido.
- Depois da entrega, o comprador dispõe do prazo indicado na página Proteção do Comprador para abrir uma reclamação. Só depois desse prazo o valor é libertado ao vendedor.
- Quando um pedido é cancelado ou uma reclamação é aceite, o reembolso é feito pelo mesmo meio de pagamento, salvo acordo diferente.
- A DUBANING não guarda PIN nem senhas de carteiras móveis ou de contas bancárias.

## 6. Entregas

As entregas são feitas por transportadoras parceiras ou pelo próprio vendedor. Os prazos indicados são estimativas. O comprador deve verificar o estado da embalagem no acto da entrega e registar qualquer problema.

## 7. Devoluções, trocas e garantia

O comprador mantém todos os direitos previstos na Lei de Defesa do Consumidor, incluindo a garantia legal contra defeitos. Cada loja pode oferecer condições mais favoráveis, indicadas na sua página. Produtos personalizados, perecíveis ou de higiene selados e abertos podem não admitir devolução, salvo defeito.

## 8. Cotações e compras de empresas

Empresas podem pedir cotações formais às lojas. Uma cotação aceite dentro do prazo de validade vincula a loja aos preços e condições indicados. Os documentos são emitidos com o NUIT indicado pelo comprador.

## 9. Conteúdos e conduta

É proibido: anunciar ou comprar produtos ilegais, contrafeitos ou proibidos (armas, medicamentos sujeitos a receita, espécies protegidas, entre outros); publicar conteúdos ofensivos, discriminatórios ou enganosos; contornar os pagamentos da plataforma; manipular avaliações; e usar a plataforma para branqueamento de capitais ou outros crimes. As avaliações só podem ser feitas por quem comprou.

## 10. Assistente virtual

A plataforma disponibiliza um assistente automático com inteligência artificial para ajudar na navegação. As respostas são informativas e podem conter erros; não substituem as condições destes Termos nem a informação do vendedor. É sempre possível pedir um atendente humano.

## 11. Propriedade intelectual

A marca, o logótipo e o software DUBANING pertencem à {{empresa}}. Os conteúdos publicados pelas lojas (fotografias, descrições) pertencem às lojas, que concedem à DUBANING licença gratuita para os mostrar e promover na plataforma.

## 12. Responsabilidade

A DUBANING presta o serviço de intermediação com diligência, mas não garante a disponibilidade ininterrupta da plataforma. Não respondemos por actos dos vendedores ou transportadoras, sem prejuízo da intervenção prevista na Proteção do Comprador e dos direitos do consumidor que não possam ser excluídos por lei.

## 13. Comunicações

Enviamos notificações na plataforma, SMS e, quando indicado, e-mail sobre pedidos, pagamentos e segurança. Os alertas de segurança e de movimentos de dinheiro não podem ser desactivados; as mensagens promocionais podem ser desactivadas a qualquer momento em Notificações.

## 14. Alterações

Podemos alterar estes Termos. Alterações relevantes são comunicadas com antecedência razoável e, quando necessário, pedimos nova aceitação no próximo acesso. A versão em vigor e o histórico de versões estão sempre disponíveis nesta página.

## 15. Reclamações e litígios

As reclamações podem ser apresentadas através do Centro de Ajuda, do e-mail {{email}} ou do livro de reclamações. Procuramos uma solução amigável no prazo de 15 dias úteis. Na falta de acordo, as partes podem recorrer à mediação ou arbitragem nos termos da Lei n.º 11/99, de 8 de Julho, ou aos tribunais judiciais da Cidade de Maputo, sem prejuízo das regras de competência aplicáveis aos consumidores.`;

const privacy = `## 1. Responsável pelo tratamento

**{{empresa}}**, NUIT {{nuit}}, {{morada}}, é responsável pelos dados pessoais tratados na plataforma DUBANING. Questões sobre privacidade: {{email}}.

Tratamos os dados com respeito pelo direito à privacidade consagrado na Constituição da República de Moçambique (incluindo o artigo 71.º, sobre a utilização da informática) e pela Lei n.º 3/2017 (Lei das Transacções Electrónicas).

## 2. Que dados recolhemos

- **Conta:** nome, número de telemóvel, e-mail (opcional), senha (guardada cifrada), fotografia de perfil.
- **Compras:** moradas de entrega e localização no mapa, pedidos, mensagens com vendedores, avaliações, dados de faturação (nome e NUIT, se indicados).
- **Pagamentos:** número da carteira móvel ou referência bancária usada e o estado do pagamento. Não guardamos PIN nem senhas.
- **Vendedores e transportadoras:** dados de identificação (BI, passaporte ou DIRE), NUIT, documentos da empresa, contas de recebimento e histórico financeiro.
- **Segurança e técnicos:** endereço IP, tipo de dispositivo e navegador, datas de acesso e registos de auditoria.
- **Assistente virtual:** as mensagens trocadas com o assistente, para responder e melhorar o serviço.

## 3. Para que usamos os dados e com que fundamento

- Executar o contrato: criar a conta, processar pedidos, pagamentos, entregas, reembolsos e levantamentos.
- Cumprir obrigações legais: emissão e conservação de documentos fiscais, prevenção de fraude e de branqueamento de capitais, resposta a autoridades.
- Interesse legítimo: segurança da plataforma, verificação de identidade de vendedores, estatísticas agregadas, melhoria do serviço.
- Consentimento: mensagens promocionais e funcionalidades opcionais. Pode retirar o consentimento a qualquer momento.

## 4. Com quem partilhamos

- **Vendedor do pedido:** nome, telefone e morada de entrega, apenas para cumprir o pedido.
- **Transportadora:** nome, telefone, morada e localização de entrega.
- **Operadores de pagamento** (M-Pesa, e-Mola, mKesh, bancos) para processar pagamentos e levantamentos.
- **Prestadores de serviços tecnológicos** (alojamento, envio de SMS, inteligência artificial), obrigados a confidencialidade e a usar os dados só para o serviço prestado.
- **Autoridades** quando a lei o exija.

**Não vendemos dados pessoais.**

## 5. Transferências para fora de Moçambique

Alguns prestadores (alojamento na nuvem, inteligência artificial) podem tratar dados fora de Moçambique. Exigimos garantias contratuais de segurança e confidencialidade equivalentes às desta política.

## 6. Durante quanto tempo guardamos

- Conta: enquanto estiver activa e até 2 anos após o último acesso.
- Documentos fiscais e registos contabilísticos: pelo prazo legal (10 anos).
- Documentos de verificação de identidade: enquanto a loja estiver activa e até 5 anos após o encerramento, para prevenção de fraude.
- Registos de aceitação de termos e contratos: pelo prazo de prescrição das obrigações correspondentes.

## 7. Segurança

Usamos ligações cifradas (HTTPS), senhas cifradas, confirmação por SMS, ficheiros de identificação em armazenamento privado, registos de auditoria e acesso restrito pela equipa. Nenhum sistema é infalível: se detectarmos uma violação que afecte os seus dados, informamos sem demora injustificada.

## 8. Os seus direitos

Pode pedir **acesso**, **correcção**, **eliminação**, **oposição** a tratamentos baseados em interesse legítimo e **portabilidade** dos seus dados, bem como retirar consentimentos. Escreva para {{email}}; respondemos no prazo de 30 dias. A eliminação pode ser limitada por obrigações legais de conservação (por exemplo, documentos fiscais).

## 9. Cookies e armazenamento local

Usamos cookies e armazenamento local estritamente necessários (sessão, segurança contra pedidos forjados, carrinho e preferências). Não usamos cookies de publicidade de terceiros.

## 10. Menores

A plataforma não se destina a menores de 18 anos sem autorização do representante legal. Se tomarmos conhecimento de dados de um menor recolhidos sem autorização, eliminamo-los.

## 11. Alterações

Publicamos aqui qualquer alteração a esta política, com a data e o número da versão. Alterações relevantes são comunicadas na plataforma e, quando necessário, pedimos nova aceitação.`;

const seller = `## Partes

**Primeira contratante:** {{empresa}}, NUIT {{nuit}}, com sede em {{morada}}, proprietária e operadora da plataforma DUBANING ("DUBANING").

**Segunda contratante:** a pessoa singular ou colectiva identificada no quadro de assinatura deste contrato ("Vendedor"), representada pelo signatário, que declara ter poderes para a obrigar.

As partes celebram o presente contrato de prestação de serviços de intermediação comercial electrónica, que se rege pelas cláusulas seguintes.

## Cláusula 1.ª — Objecto

1. A DUBANING presta ao Vendedor serviços de intermediação comercial electrónica: disponibilização de uma loja virtual, exposição de produtos, processamento e guarda de pagamentos por conta do Vendedor, emissão de documentos comerciais em seu nome, ferramentas de gestão, ligação a transportadoras e apoio ao cliente.
2. O contrato de compra e venda é celebrado directamente entre o Vendedor e o comprador. A DUBANING actua como intermediária e não adquire a propriedade dos produtos.

## Cláusula 2.ª — Verificação do Vendedor

1. O Vendedor entrega os documentos de identificação pedidos (BI, passaporte ou DIRE, NUIT e, no caso de empresas, certidão de registo) e garante que são verdadeiros e válidos.
2. A DUBANING pode recusar ou suspender a loja quando os documentos ou dados não sejam confirmados, ou existam indícios de fraude.
3. O Vendedor mantém os seus dados actualizados, incluindo o regime de IVA e o NUIT.

## Cláusula 3.ª — Obrigações do Vendedor

O Vendedor obriga-se a:

- anunciar apenas produtos lícitos, próprios ou que esteja autorizado a vender, com descrição, fotografias, preço e stock verdadeiros;
- cumprir a Lei de Defesa do Consumidor, incluindo a garantia legal, e as políticas de devolução da plataforma;
- preparar e entregar os pedidos nos prazos indicados;
- responder às mensagens e reclamações dos compradores com prontidão;
- não desviar compradores para pagamentos fora da plataforma;
- cumprir as suas obrigações fiscais, incluindo a liquidação de IVA quando aplicável;
- tratar os dados pessoais dos compradores apenas para cumprir os pedidos, com confidencialidade.

## Cláusula 4.ª — Remuneração da DUBANING

1. Pela intermediação, o Vendedor paga à DUBANING uma **comissão sobre o valor dos produtos** de cada venda entregue, à taxa em vigor na tabela de Taxas & Comissões (geral ou por categoria). A comissão aplicável a cada pedido fica fixada no momento da compra.
2. Os portes de envio pertencem à transportadora e não estão sujeitos a comissão.
3. Podem ainda aplicar-se as taxas indicadas na tabela em vigor: taxa de levantamento, taxa de antecipação de saldo e serviços opcionais (por exemplo, o Assistente IA da loja).
4. A comissão e as taxas são **retidas no saldo** do Vendedor. A DUBANING emite mensalmente a fatura-recibo correspondente, disponível na Carteira.
5. As condições comerciais em vigor à data da assinatura constam do Anexo I. Alterações às taxas são comunicadas com pelo menos 30 dias de antecedência e não se aplicam a pedidos já feitos.

## Cláusula 5.ª — Pagamentos, retenção e levantamentos

1. O valor pago pelo comprador é recebido pela DUBANING por conta do Vendedor e mantido em custódia até à entrega do pedido.
2. Após a entrega, o valor da venda, deduzido da comissão, fica **a libertar** durante o prazo de retenção (Anexo I), destinado a permitir reclamações do comprador. Terminado esse prazo, fica disponível para levantamento.
3. A DUBANING pode fixar um prazo de retenção diferente para uma loja em função do risco ou historial, comunicando-o ao Vendedor.
4. O Vendedor pode pedir a **antecipação** do saldo a libertar, mediante a taxa em vigor, sujeita a aprovação.
5. Os levantamentos são feitos para contas de recebimento em nome do Vendedor, confirmadas por código SMS. Cada levantamento tem comprovativo com código de verificação.
6. Nas vendas com pagamento na entrega, o valor só é creditado depois de a transportadora depositar o dinheiro recebido.

## Cláusula 6.ª — Reembolsos, reclamações e compensação

1. Se um pedido for cancelado ou uma reclamação for decidida a favor do comprador, o valor correspondente é estornado, incluindo, quando já creditado, por débito no saldo do Vendedor; a comissão desse pedido é igualmente estornada.
2. Se o saldo não for suficiente, a DUBANING pode compensar o valor em vendas futuras ou exigir o pagamento ao Vendedor.

## Cláusula 7.ª — Documentos fiscais

O Vendedor autoriza a DUBANING a emitir, em seu nome e com os seus dados fiscais, cotações, faturas pró-forma, faturas-recibo, recibos e notas de crédito relativos às vendas feitas na plataforma, numerados sequencialmente e com mecanismo de integridade. O Vendedor é o responsável fiscal pelas vendas.

## Cláusula 8.ª — Propriedade intelectual e conteúdos

O Vendedor garante que tem direito a usar as marcas, fotografias e textos que publica e concede à DUBANING licença não exclusiva e gratuita para os exibir e promover enquanto vigorar o contrato.

## Cláusula 9.ª — Protecção de dados e confidencialidade

Cada parte trata os dados pessoais a que tenha acesso apenas para a execução deste contrato, com medidas de segurança adequadas, nos termos da Política de Privacidade. As condições comerciais e informações não públicas da outra parte são confidenciais.

## Cláusula 10.ª — Prevenção de fraude e branqueamento de capitais

A DUBANING pode suspender pagamentos, levantamentos ou a loja quando existam indícios de fraude, de operações ilícitas ou de violação da legislação de prevenção e combate ao branqueamento de capitais e financiamento do terrorismo, e comunicar às autoridades competentes quando a lei o exija.

## Cláusula 11.ª — Suspensão e cessação

1. O contrato tem duração indeterminada.
2. O Vendedor pode cessá-lo a todo o tempo, encerrando a loja, depois de cumprir os pedidos em curso.
3. A DUBANING pode cessá-lo com aviso prévio de 30 dias, ou de imediato em caso de incumprimento grave (fraude, produtos proibidos, reclamações graves e repetidas, desvio de pagamentos).
4. Na cessação, o saldo é pago ao Vendedor depois de terminados os prazos de reclamação dos pedidos entregues e deduzidos os valores em dívida.

## Cláusula 12.ª — Responsabilidade

Cada parte responde pelos danos que cause por incumprimento culposo. A responsabilidade da DUBANING por lucros cessantes fica limitada, nos termos legais, ao valor das comissões cobradas ao Vendedor nos 12 meses anteriores ao facto.

## Cláusula 13.ª — Comunicações e assinatura electrónica

1. As comunicações são feitas pela plataforma, por SMS para o telemóvel da conta e por e-mail, quando indicado.
2. As partes reconhecem a validade da assinatura electrónica deste contrato e do respectivo registo (data, hora, IP, versão e código de integridade), nos termos da Lei n.º 3/2017, de 9 de Janeiro.

## Cláusula 14.ª — Alterações

A DUBANING pode actualizar este contrato, comunicando a nova versão com 30 dias de antecedência. Se o Vendedor não concordar, pode cessar o contrato sem penalização antes da entrada em vigor.

## Cláusula 15.ª — Lei e foro

O contrato rege-se pela lei moçambicana. Os litígios são resolvidos preferencialmente por acordo ou mediação; na falta deste, por arbitragem nos termos da Lei n.º 11/99, de 8 de Julho, ou pelo Tribunal Judicial da Cidade de Maputo.`;

const carrier = `## Partes

**Primeira contratante:** {{empresa}}, NUIT {{nuit}}, com sede em {{morada}}, operadora da plataforma DUBANING ("DUBANING").

**Segunda contratante:** a transportadora identificada no quadro de assinatura ("Parceiro Logístico"), representada pelo signatário, que declara ter poderes para a obrigar.

## Cláusula 1.ª — Objecto

O Parceiro Logístico presta serviços de recolha e entrega dos pedidos feitos na DUBANING, nas zonas e tarifas que configurar na plataforma, e a DUBANING disponibiliza-lhe os pedidos, as ferramentas de gestão de entregas e o processamento dos pagamentos dos portes.

## Cláusula 2.ª — Obrigações do Parceiro Logístico

- Manter licenças, seguros e documentação dos veículos e estafetas exigidos por lei.
- Recolher e entregar os pedidos com cuidado, nos prazos anunciados, actualizando o estado de cada entrega na plataforma.
- Confirmar a entrega ao destinatário correcto e registar incidentes.
- Responder pela perda ou dano dos pedidos sob a sua guarda, salvo caso fortuito ou de força maior.
- Tratar os dados dos compradores apenas para a entrega, com confidencialidade.

## Cláusula 3.ª — Pagamento na entrega

1. Nas encomendas com pagamento na entrega, o Parceiro Logístico recebe o valor do comprador **por conta da DUBANING e do vendedor**.
2. O valor recebido, deduzido dos portes que lhe pertencem, é depositado na conta indicada pela DUBANING e declarado na plataforma no prazo máximo de 48 horas.
3. Acima do limite de dívida em vigor, a plataforma deixa de atribuir encomendas com pagamento na entrega até à regularização.
4. A falta de depósito constitui incumprimento grave e pode ser comunicada às autoridades.

## Cláusula 4.ª — Remuneração

1. O Parceiro Logístico recebe os portes das entregas concluídas, segundo as tarifas que publica na plataforma.
2. Os portes ficam a libertar durante o prazo de retenção em vigor e depois disponíveis para levantamento; aplicam-se as taxas de levantamento e antecipação da tabela em vigor (Anexo I).

## Cláusula 5.ª — Prevenção de fraude e branqueamento de capitais

A DUBANING pode suspender levantamentos ou a conta quando existam indícios de fraude ou de operações ilícitas, e comunicar às autoridades quando a lei o exija.

## Cláusula 6.ª — Duração e cessação

O contrato tem duração indeterminada. Qualquer parte o pode cessar com 15 dias de aviso prévio, ou de imediato em caso de incumprimento grave. Na cessação, as entregas em curso são concluídas e os valores acertados.

## Cláusula 7.ª — Assinatura electrónica, lei e foro

As partes reconhecem a validade da assinatura electrónica deste contrato nos termos da Lei n.º 3/2017, de 9 de Janeiro. Aplica-se a lei moçambicana; os litígios são resolvidos por acordo, mediação, arbitragem (Lei n.º 11/99) ou pelo Tribunal Judicial da Cidade de Maputo.`;

module.exports = [
    { slug: 'terms', title: 'Termos e Condições de Utilização', body: terms, audience: 'all' },
    { slug: 'privacy', title: 'Política de Privacidade', body: privacy, audience: 'all' },
    { slug: 'seller_agreement', title: 'Contrato de Prestação de Serviços de Intermediação — Vendedores', body: seller, audience: 'seller' },
    { slug: 'carrier_agreement', title: 'Contrato de Parceria Logística — Transportadoras', body: carrier, audience: 'carrier' },
];
