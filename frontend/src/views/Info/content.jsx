import { Link } from "react-router-dom";

// Valores comerciais da plataforma — CONFIRMAR com a direção antes do lançamento
// Valores por omissão; os valores reais vêm de /content/settings (Administração → Definições)
export const PLATFORM = {
    commissionPct: 8, // comissão por venda concluída (%)
    motoboyFee: 150, // MT por pedido/loja
    payoutDays: 7, // dias após entrega para o saldo ficar disponível
    disputeDays: 7, // dias após a entrega para abrir uma reclamação
    supportPhone: "+258 84 000 0000",
    supportWhatsApp: "258840000000",
    supportEmail: "apoio@dubaning.co.mz",
    address: "Av. 24 de Julho, Maputo",
};

/**
 * Conteúdo das páginas informativas. Cada entrada: { title, group, intro, body }
 * Nota: Termos e Privacidade são um modelo base e devem ser revistos por um jurista.
 */
export const buildPages = (PLATFORM) => ({
    help: {
        title: "Central de Ajuda",
        group: "Apoio",
        intro: "Como podemos ajudar? Encontre respostas rápidas ou fale connosco.",
        body: (
            <>
                <div className="row g-3 mb-4">
                    {[
                        ["bi-bag-check", "Como comprar", "/how-to-buy"],
                        ["bi-phone", "Pagamentos", "/payments"],
                        ["bi-truck", "Entregas", "/shipping"],
                        ["bi-shield-check", "Proteção do Comprador", "/buyer-protection"],
                        ["bi-shop", "Vender na DUBANING", "/sell"],
                        ["bi-question-circle", "Perguntas frequentes", "/faq"],
                    ].map(([icon, label, to]) => (
                        <div className="col-6 col-md-4" key={to}>
                            <Link to={to} className="dz-store-card py-4">
                                <i className={`bi ${icon} fs-3`} style={{ color: "var(--dz-orange)" }}></i>
                                <strong className="small">{label}</strong>
                            </Link>
                        </div>
                    ))}
                </div>
                <h2>Precisa de falar connosco?</h2>
                <p>A nossa equipa responde de segunda a sábado, das 8h às 18h (hora de Maputo).</p>
                <ul>
                    <li>WhatsApp: <a href={`https://wa.me/${PLATFORM.supportWhatsApp}`} target="_blank" rel="noreferrer">{PLATFORM.supportPhone}</a></li>
                    <li>Email: <a href={`mailto:${PLATFORM.supportEmail}`}>{PLATFORM.supportEmail}</a></li>
                    <li>Problema com um pedido? Abra-o em <Link to="/account/orders">Os meus pedidos</Link> e use o chat com o vendedor.</li>
                </ul>
            </>
        ),
    },
    faq: {
        title: "Perguntas frequentes",
        group: "Apoio",
        intro: "As dúvidas mais comuns de compradores e vendedores.",
        faq: [
            ["Preciso de conta para comprar?", "Pode explorar e adicionar ao carrinho sem conta. Para finalizar a compra precisa de uma conta com o seu número de telemóvel."],
            ["Que formas de pagamento aceitam?", "M-Pesa (Vodacom), e-Mola (Movitel), mKesh (Tmcel) e pagamento em dinheiro na entrega, quando o vendedor o permite."],
            ["Quanto custa a entrega?", `A entrega por Motoboy DUBANING custa ${PLATFORM.motoboyFee} MT por loja. O levantamento na loja é grátis.`],
            ["Comprei a várias lojas. Recebo tudo junto?", "Não necessariamente. Cada loja prepara e envia o seu pedido, por isso verá um pedido separado por loja em \"Os meus pedidos\"."],
            ["E se o produto não chegar?", `Está coberto pela Proteção do Comprador: se o pedido não chegar ou não corresponder ao anúncio, abra uma reclamação até ${PLATFORM.disputeDays} dias após a data prevista de entrega.`],
            ["Posso pedir fatura com NUIT?", "Sim. Depois de confirmado o pedido, a fatura (com NUIT e IVA) e o recibo ficam disponíveis no detalhe do pedido."],
            ["Como abro uma loja?", "Crie uma conta, vá a \"Vender na DUBANING\" e preencha o nome, categoria e localização da loja. Leva cerca de 5 minutos."],
            ["Quando recebo o dinheiro das vendas?", `O valor fica disponível na sua carteira ${PLATFORM.payoutDays} dias após a entrega confirmada e pode ser levantado para M-Pesa, e-Mola ou conta bancária.`],
        ],
    },
    "how-to-buy": {
        title: "Como comprar",
        group: "Comprar",
        intro: "Comprar na DUBANING é simples e seguro.",
        steps: [
            ["bi-search", "Encontre o produto", "Pesquise ou navegue pelas categorias. Filtre por província para encontrar vendedores perto de si."],
            ["bi-cart-plus", "Adicione ao carrinho", "Escolha a opção (tamanho, cor) e a quantidade. Pode juntar produtos de várias lojas."],
            ["bi-geo-alt", "Indique a entrega", "Motoboy até à sua porta ou levantamento grátis na loja."],
            ["bi-phone", "Pague como preferir", "M-Pesa, e-Mola, mKesh ou dinheiro na entrega."],
            ["bi-box-seam", "Acompanhe o pedido", "Veja o estado em \"Os meus pedidos\" e fale com o vendedor pelo chat."],
            ["bi-star", "Avalie", "Depois de receber, deixe a sua avaliação e ajude outros compradores."],
        ],
    },
    payments: {
        title: "Pagamentos",
        group: "Comprar",
        intro: "Pague com a carteira móvel que já usa no dia a dia.",
        body: (
            <>
                <h2>Carteiras móveis</h2>
                <ul>
                    <li><strong>M-Pesa</strong> — números Vodacom (84, 85)</li>
                    <li><strong>e-Mola</strong> — números Movitel (86, 87)</li>
                    <li><strong>mKesh</strong> — números Tmcel (82, 83)</li>
                </ul>
                <p>No checkout indique o número da carteira. Receberá no telemóvel um pedido de confirmação com o valor exato; basta introduzir o seu PIN.</p>
                <h2>Pagamento na entrega</h2>
                <p>Pague em dinheiro ao motoboy ou na loja quando levantar. Tenha o valor certo, se possível.</p>
                <h2>Segurança</h2>
                <p>A DUBANING nunca lhe pede o PIN por chamada, SMS ou WhatsApp. Pague sempre dentro da plataforma — pagamentos feitos fora não estão cobertos pela Proteção do Comprador.</p>
            </>
        ),
    },
    shipping: {
        title: "Entregas",
        group: "Comprar",
        intro: "Receba em casa ou levante na loja.",
        body: (
            <>
                <h2>Como funciona</h2>
                <p>No checkout escolhe, para cada loja, como quer receber. O preço depende da distância entre a loja e o seu endereço (mesma cidade, mesma província ou outra província) e é sempre mostrado antes de confirmar.</p>
                <h2>Motoboy</h2>
                <p>Entrega no mesmo dia ou no dia seguinte nas cidades cobertas (Maputo, Matola, Beira, Nampula), a partir de {PLATFORM.motoboyFee} MT. O estafeta pede o <strong>código de entrega</strong> de 4 dígitos que aparece no seu pedido.</p>
                <h2>Transportadora</h2>
                <p>Envios para todas as províncias através das transportadoras parceiras, em 3–6 dias úteis.</p>
                <h2>Pontos de recolha</h2>
                <p>Levante a encomenda num ponto DUBANING perto de si, com portes mais baixos. Veja os pontos no mapa em <Link to="/partners/logistics">Parceiros de entrega</Link>.</p>
                <h2>Rastreio</h2>
                <p>Cada envio tem um código <strong>DZ…MZ</strong>. Acompanhe-o em <Link to="/track">Rastrear encomenda</Link>.</p>
                <h2>Estados do pedido</h2>
                <ol>
                    <li><strong>Novo</strong> — a loja recebeu o pedido.</li>
                    <li><strong>Confirmado</strong> — a loja aceitou e confirmou o stock.</li>
                    <li><strong>Em preparação</strong> — a embalar.</li>
                    <li><strong>Enviado</strong> — a caminho ou pronto a levantar.</li>
                    <li><strong>Entregue</strong> — concluído. Já pode avaliar.</li>
                </ol>
            </>
        ),
    },
    "buyer-protection": {
        title: "Proteção do Comprador",
        group: "Comprar",
        intro: "Compre com confiança: se algo correr mal, nós ajudamos.",
        body: (
            <>
                <h2>O que está coberto</h2>
                <ul>
                    <li>O pedido não chegou.</li>
                    <li>O produto é diferente do anúncio (modelo, tamanho, estado).</li>
                    <li>O produto chegou danificado.</li>
                </ul>
                <h2>Como reclamar</h2>
                <p>Fale primeiro com o vendedor pelo chat. Se não houver solução em 48h, contacte o apoio até {PLATFORM.disputeDays} dias após a data prevista de entrega, com fotos e o número do pedido.</p>
                <h2>O que não está coberto</h2>
                <ul>
                    <li>Pagamentos feitos fora da DUBANING.</li>
                    <li>Arrependimento depois de usar o produto, salvo política de devolução do vendedor.</li>
                </ul>
            </>
        ),
    },
    fees: {
        title: "Taxas & Comissões",
        group: "Vender",
        intro: "Abrir loja é grátis. Só paga quando vende.",
        body: (
            <>
                <div className="row g-3 mb-3">
                    {[
                        ["Abertura de loja", "Grátis"],
                        ["Publicar produtos", "Grátis e ilimitado"],
                        ["Comissão por venda", `${PLATFORM.commissionPct}%`],
                    ].map(([k, v]) => (
                        <div className="col-md-4" key={k}>
                            <div className="border rounded-3 p-3 text-center h-100">
                                <div className="small text-muted">{k}</div>
                                <div className="h4 fw-bold mb-0" style={{ color: "var(--dz-orange)" }}>{v}</div>
                            </div>
                        </div>
                    ))}
                </div>
                <p>A comissão é calculada sobre o valor dos produtos (sem a taxa de entrega) e só é cobrada em pedidos entregues. Pedidos cancelados não pagam comissão.</p>
                <p>O saldo fica disponível {PLATFORM.payoutDays} dias após a entrega e pode ser levantado para M-Pesa, e-Mola, mKesh ou conta bancária.</p>
            </>
        ),
    },
    contact: {
        title: "Contacto",
        group: "Apoio",
        intro: "Estamos aqui para ajudar.",
        body: (
            <ul className="list-unstyled d-grid gap-3">
                <li><i className="bi bi-whatsapp me-2 text-success"></i>WhatsApp: <a href={`https://wa.me/${PLATFORM.supportWhatsApp}`} target="_blank" rel="noreferrer">{PLATFORM.supportPhone}</a></li>
                <li><i className="bi bi-envelope me-2"></i>Email: <a href={`mailto:${PLATFORM.supportEmail}`}>{PLATFORM.supportEmail}</a></li>
                <li><i className="bi bi-geo-alt me-2"></i>{PLATFORM.address}</li>
                <li><i className="bi bi-clock me-2"></i>Segunda a sábado, 8h–18h</li>
            </ul>
        ),
    },
    about: {
        title: "Sobre a DUBANING",
        group: "Apoio",
        intro: "O marketplace feito em Moçambique, para Moçambique.",
        body: (
            <>
                <p>A DUBANING liga compradores e vendedores de todo o país num só lugar — da loja de eletrónica em Maputo ao produtor de arroz em Chókwè e à costureira de capulanas na Beira.</p>
                <h2>A nossa missão</h2>
                <p>Tornar o comércio digital acessível a qualquer pessoa com um telemóvel: pagamentos com carteira móvel, documentos comerciais com NUIT para empresas e entregas pensadas para as nossas cidades.</p>
                <h2>O que nos distingue</h2>
                <ul>
                    <li>Pagamentos com M-Pesa, e-Mola e mKesh.</li>
                    <li>Faturas, cotações e recibos digitais para PMEs.</li>
                    <li>Chat direto com o vendedor.</li>
                    <li>Avaliações apenas de compras verificadas.</li>
                </ul>
            </>
        ),
    },
    terms: {
        title: "Termos & Condições",
        group: "Legal",
        intro: "Regras de utilização da plataforma DUBANING.",
        body: (
            <>
                <h2>1. Âmbito</h2>
                <p>Estes termos regulam a utilização da DUBANING por compradores e vendedores, nos termos da legislação moçambicana aplicável, incluindo a Lei das Transações Eletrónicas (Lei n.º 3/2017) e a Lei de Defesa do Consumidor (Lei n.º 22/2009).</p>
                <h2>2. Conta</h2>
                <p>A conta é pessoal e está associada a um número de telemóvel moçambicano. O utilizador é responsável pela confidencialidade da sua senha.</p>
                <h2>3. Vendedores</h2>
                <p>O vendedor garante que os produtos anunciados são legais, que a descrição é verdadeira e que tem stock. Empresas devem indicar o NUIT para emissão de faturas.</p>
                <h2>4. Pagamentos e comissões</h2>
                <p>Os pagamentos são processados dentro da plataforma. A DUBANING cobra uma comissão sobre vendas concluídas conforme a página <Link to="/fees">Taxas & Comissões</Link>.</p>
                <h2>5. Produtos proibidos</h2>
                <p>Armas, medicamentos sujeitos a receita, produtos contrafeitos, espécies protegidas e qualquer artigo cuja venda seja proibida em Moçambique.</p>
                <h2>6. Litígios</h2>
                <p>Reclamações seguem o processo descrito em <Link to="/buyer-protection">Proteção do Comprador</Link>. Em último caso, aplica-se a lei moçambicana e o foro da cidade de Maputo.</p>
            </>
        ),
    },
    privacy: {
        title: "Política de Privacidade",
        group: "Legal",
        intro: "Como tratamos os seus dados pessoais.",
        body: (
            <>
                <h2>Dados que recolhemos</h2>
                <p>Nome, número de telemóvel, email (opcional), moradas de entrega, histórico de pedidos e mensagens trocadas no chat.</p>
                <h2>Para que os usamos</h2>
                <ul>
                    <li>Processar pedidos, pagamentos e entregas.</li>
                    <li>Permitir a comunicação entre comprador e vendedor.</li>
                    <li>Prevenir fraude e cumprir obrigações legais e fiscais.</li>
                </ul>
                <h2>Partilha</h2>
                <p>Partilhamos com o vendedor apenas o necessário para entregar o pedido (nome, telefone e morada). Não vendemos os seus dados.</p>
                <h2>Os seus direitos</h2>
                <p>Pode pedir acesso, correção ou eliminação dos seus dados através de <a href={`mailto:${PLATFORM.supportEmail}`}>{PLATFORM.supportEmail}</a>.</p>
            </>
        ),
    },
});

export const PAGES = buildPages(PLATFORM);

export const NAV_GROUPS = ["Comprar", "Vender", "Apoio", "Legal"];
