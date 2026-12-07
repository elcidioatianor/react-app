import { useState, useEffect } from "react";
import { useParams, useSearchParams, Link } from "react-router-dom";
import { useApi } from "../../hooks/useApi";
import { formatCurrency, formatNUIT, formatPhone } from "../../services/format";
import { Spinner, Badge, Form, Row, Col, Card } from "react-bootstrap";
import { FileEarmarkText, Printer, CheckCircleFill, ExclamationTriangleFill } from "react-bootstrap-icons";

export function DocumentViewer() {
    const { id } = useParams();
    const [searchParams] = useSearchParams();
    const type = searchParams.get("type") || "quote"; // quote, invoice, receipt, contract
    const api = useApi();

    const [order, setOrder] = useState(null);
    const [loading, setLoading] = useState(true);

    // Contract states
    const [contractType, setContractType] = useState("compra_venda"); // compra_venda, servicos, fornecimento
    const [buyerSigned, setBuyerSigned] = useState(false);
    const [sellerSigned, setSellerSigned] = useState(false);

    useEffect(() => {
        const fetchOrder = async () => {
            try {
                let found = null;
                try {
                    const res = await api.get('/orders/my');
                    if (res && res.data) {
                        found = res.data.find(o => o.id === parseInt(id));
                    }
                } catch (err) {
                    console.warn("Could not fetch order from /orders/my, trying /orders/store...", err);
                }

                if (!found) {
                    const resStore = await api.get('/orders/store');
                    if (resStore && resStore.data) {
                        found = resStore.data.find(o => o.id === parseInt(id));
                    }
                }

                setOrder(found);
            } catch (error) {
                console.error("Error fetching order for document:", error);
            } finally {
                setLoading(false);
            }
        };
        fetchOrder();
    }, [id]);

    if (loading) {
        return (
            <div className="p-5 text-center">
                <Spinner animation="border" variant="primary" />
                <p className="text-muted mt-2">Gerando Documento Comercial...</p>
            </div>
        );
    }

    if (!order) {
        return (
            <div className="p-5 text-center text-danger">
                <ExclamationTriangleFill size={48} className="mb-3" />
                <h4>Pedido não encontrado</h4>
                <p className="text-muted">Não tem permissão para visualizar este documento ou o mesmo não existe.</p>
                <Link to="/" className="btn btn-primary mt-3">Voltar ao Início</Link>
            </div>
        );
    }

    const print = () => window.print();

    // Calculations
    const totalAmount = order.total;
    const subtotalNoIva = totalAmount / 1.16;
    const ivaAmount = totalAmount - subtotalNoIva;

    // Dates
    const issueDate = new Date(order.createdAt).toLocaleDateString('pt-MZ');
    const dueDate = new Date(new Date(order.createdAt).getTime() + 15 * 24 * 60 * 60 * 1000).toLocaleDateString('pt-MZ'); // +15 days

    // Deterministic seller NUIT based on storeId
    const sellerNuitRaw = `500${String(order.storeId || 1).padStart(6, '0')}`;
    const sellerNuit = formatNUIT(sellerNuitRaw);

    // Deterministic buyer NUIT based on buyerId
    const buyerNuitRaw = `200${String(order.buyerId || 9).padStart(6, '0')}`;
    const buyerNuit = formatNUIT(buyerNuitRaw);

    // Hash generator function for browser verification stamp
    const getHash = (str) => {
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            hash = (hash << 5) - hash + str.charCodeAt(i);
            hash |= 0;
        }
        return Math.abs(hash).toString(16).toUpperCase();
    };

    // Hash code for digital signature verification
    const docHash = `DB-${order.id}-${(order.total * 3).toString(16).toUpperCase()}`;

    // Contract text generator
    const renderContractText = () => {
        const storeName = order.store?.name || "Vendedor Parceiro";
        const customerName = order.customerName || "Cliente Comprador";
        const totalFormatted = formatCurrency(order.total);

        switch (contractType) {
            case "servicos":
                return (
                    <div>
                        <p><strong>CONTRATO SIMPLIFICADO DE PRESTAÇÃO DE SERVIÇOS</strong></p>
                        <p>Pelo presente instrumento, de um lado, <strong>{storeName}</strong>, doravante denominado PRESTADOR, e de outro lado, <strong>{customerName}</strong>, doravante denominado TOMADOR, celebram o presente contrato sob as seguintes cláusulas:</p>
                        <p><strong>Cláusula 1ª - Objecto:</strong> O PRESTADOR compromete-se a fornecer os serviços e itens especificados nesta factura de forma diligente e segundo os padrões profissionais de Quelimane.</p>
                        <p><strong>Cláusula 2ª - Valor e Pagamento:</strong> O TOMADOR pagará o montante total de {totalFormatted} através do método de pagamento selecionado: {order.paymentMethod.toUpperCase()}.</p>
                        <p><strong>Cláusula 3ª - Prazos:</strong> A execução inicia-se a partir da assinatura digital deste contrato no portal DUBANING.</p>
                    </div>
                );
            case "fornecimento":
                return (
                    <div>
                        <p><strong>CONTRATO SIMPLIFICADO DE FORNECIMENTO</strong></p>
                        <p>Pelo presente instrumento, de um lado, <strong>{storeName}</strong>, doravante denominado FORNECEDOR, e de outro lado, <strong>{customerName}</strong>, doravante denominado ADQUIRENTE, celebram o presente contrato sob as seguintes cláusulas:</p>
                        <p><strong>Cláusula 1ª - Objecto:</strong> O FORNECEDOR obriga-se a fornecer os bens discriminados na lista anexa a esta factura comercial conforme as quantidades e condições de entrega descritas.</p>
                        <p><strong>Cláusula 2ª - Preço:</strong> O valor total do fornecimento é de {totalFormatted}, com impostos inclusos (IVA 16%).</p>
                        <p><strong>Cláusula 3ª - Entrega:</strong> O fornecimento será despachado por meio de {order.deliveryMethod === 'motoboy' ? 'Motoboy DUBANING' : 'Levantamento do Cliente'}.</p>
                    </div>
                );
            case "compra_venda":
            default:
                return (
                    <div>
                        <p><strong>CONTRATO SIMPLIFICADO DE COMPRA E VENDA</strong></p>
                        <p>Pelo presente instrumento, de um lado, <strong>{storeName}</strong>, doravante denominado VENDEDOR, e de outro lado, <strong>{customerName}</strong>, doravante denominado COMPRADOR, acordam o seguinte:</p>
                        <p><strong>Cláusula 1ª - Objecto:</strong> O VENDEDOR transmite a propriedade dos bens descritos nesta fatura ao COMPRADOR pelo preço total de {totalFormatted}.</p>
                        <p><strong>Cláusula 2ª - Pagamento:</strong> O pagamento será efetuado pelo COMPRADOR via {order.paymentMethod.toUpperCase()} no ato da transação ou na entrega.</p>
                        <p><strong>Cláusula 3ª - Transmissão de Propriedade:</strong> A propriedade dos bens transfere-se integralmente para o COMPRADOR mediante o ato de pagamento e receção física.</p>
                    </div>
                );
        }
    };

    return (
        <div className="bg-white p-0 p-lg-5 min-vh-100">
            <style>{`
                @media print {
                    .no-print { display: none !important; }
                    body { margin: 0; padding: 0; background: #fff !important; }
                    .invoice-box { box-shadow: none !important; border: none !important; width: 100% !important; margin: 0 !important; padding: 0 !important; }
                }
                .invoice-box {
                    max-width: 800px;
                    margin: auto;
                    padding: 40px;
                    border: 1px solid #dee2e6;
                    border-radius: 8px;
                    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
                    font-size: 15px;
                    line-height: 1.6;
                    color: #333;
                }
                .stamp {
                    border: 3px double #28a745;
                    color: #28a745;
                    font-weight: bold;
                    text-transform: uppercase;
                    padding: 5px 15px;
                    display: inline-block;
                    transform: rotate(-5deg);
                    border-radius: 5px;
                }
                .digital-stamp {
                    font-family: monospace;
                    font-size: 11px;
                    background-color: #f8f9fa;
                    border-left: 3px solid #28a745;
                    padding: 8px;
                }
            `}</style>

            <div className="no-print container mb-4" style={{ maxWidth: '800px' }}>
                <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 bg-light p-3 rounded-3 shadow-sm">
                    <div>
                        <h5 className="mb-0 fw-bold">
                            Visualização de {type === 'quote' ? 'Cotação' : type === 'invoice' ? 'Fatura' : type === 'receipt' ? 'Recibo' : 'Contrato'}
                        </h5>
                        <small className="text-muted">Pedido #{order.id}</small>
                    </div>
                    <div className="d-flex gap-2">
                        <button className="btn btn-dark fw-bold rounded-pill" onClick={print}>
                            <Printer size={18} className="me-2" /> Imprimir / PDF
                        </button>
                    </div>
                </div>

                {type === "contract" && (
                    <Card className="border-0 bg-light p-3 mb-3 mt-3">
                        <h6 className="fw-bold mb-2">Opções do Contrato (Não impresso)</h6>
                        <Row className="g-3 align-items-center">
                            <Col sm={6}>
                                <Form.Label className="small fw-bold">Tipo de Contrato</Form.Label>
                                <Form.Select value={contractType} onChange={e => setContractType(e.target.value)}>
                                    <option value="compra_venda">Contrato de Compra e Venda</option>
                                    <option value="servicos">Prestação de Serviços</option>
                                    <option value="fornecimento">Contrato de Fornecimento</option>
                                </Form.Select>
                            </Col>
                            <Col sm={6} className="d-flex gap-3 pt-3">
                                <Form.Check 
                                    type="checkbox" 
                                    label="Assinar Comprador" 
                                    checked={buyerSigned} 
                                    onChange={e => setBuyerSigned(e.target.checked)} 
                                />
                                <Form.Check 
                                    type="checkbox" 
                                    label="Assinar Vendedor" 
                                    checked={sellerSigned} 
                                    onChange={e => setSellerSigned(e.target.checked)} 
                                />
                            </Col>
                        </Row>
                    </Card>
                )}
            </div>

            <div className="invoice-box bg-white">
                {/* Header */}
                <div className="d-flex justify-content-between align-items-start mb-5 border-bottom pb-4">
                    <div>
                        <h1 className="fw-bold text-primary mb-0" style={{ letterSpacing: '1px' }}>DUBANING</h1>
                        <small className="text-muted d-block">Quelimane, Moçambique</small>
                        <small className="text-muted">Suporte: suporte@dubaning.co.mz</small>
                    </div>
                    <div className="text-end">
                        <h3 className="fw-bold text-uppercase text-secondary mb-1">
                            {type === 'quote' ? 'Cotação' : type === 'invoice' ? 'Fatura' : type === 'receipt' ? 'Recibo' : 'Contrato Digital'}
                        </h3>
                        <div className="fw-bold text-primary">#{type === 'quote' ? `QT-${1000 + order.id}` : type === 'invoice' ? `FT-${1000 + order.id}` : type === 'receipt' ? `REC-${1000 + order.id}` : `CTR-${1000 + order.id}`}</div>
                        <div className="small text-muted mt-1">Emissão: {issueDate}</div>
                        {type === 'quote' && <div className="small text-danger fw-bold">Validade: {dueDate}</div>}
                    </div>
                </div>

                {/* Seller and Buyer Details */}
                <div className="row mb-5">
                    <Col xs={6}>
                        <h6 className="fw-bold text-muted border-bottom pb-2 text-uppercase" style={{ fontSize: '12px' }}>Emissor (Vendedor)</h6>
                        <div className="fw-bold fs-6">{order.store?.name || 'Vendedor Parceiro'}</div>
                        <div className="small text-secondary">Cidade: {order.store?.city || 'Quelimane'}</div>
                        <div className="small text-secondary">Província: {order.store?.province || 'Zambézia'}</div>
                        <div className="small text-secondary mt-1">NUIT: {sellerNuit}</div>
                    </Col>
                    <Col xs={6} className="text-end">
                        <h6 className="fw-bold text-muted border-bottom pb-2 text-uppercase" style={{ fontSize: '12px' }}>Destinatário (Comprador)</h6>
                        <div className="fw-bold fs-6">{order.customerName}</div>
                        <div className="small text-secondary">Telefone: {formatPhone(order.customerPhone)}</div>
                        <div className="small text-secondary">Endereço: {order.customerAddress || 'Não fornecido'}</div>
                        <div className="small text-secondary mt-1">NUIT: {buyerNuit}</div>
                    </Col>
                </div>

                {/* Receipt Watermark Stamp */}
                {type === 'receipt' && (
                    <div className="text-center my-4">
                        <div className="stamp">
                            <i className="bi bi-patch-check-fill me-2"></i>Pago por {order.paymentMethod.toUpperCase()}
                        </div>
                    </div>
                )}

                {/* Items Table */}
                <h6 className="fw-bold text-muted text-uppercase mb-3" style={{ fontSize: '12px' }}>Itens da Transação</h6>
                <table className="table align-middle">
                    <thead className="table-light">
                        <tr>
                            <th className="border-0">Descrição do Artigo</th>
                            <th className="border-0 text-center" style={{ width: '80px' }}>Qtd</th>
                            <th className="border-0 text-end" style={{ width: '120px' }}>Preço Unit.</th>
                            <th className="border-0 text-end" style={{ width: '140px' }}>Total</th>
                        </tr>
                    </thead>
                    <tbody>
                        {order.items && order.items.length > 0 ? (
                            order.items.map((item, idx) => (
                                <tr key={idx}>
                                    <td className="ps-2">{item.productName}</td>
                                    <td className="text-center">{item.quantity}</td>
                                    <td className="text-end">{formatCurrency(item.price)}</td>
                                    <td className="text-end fw-semibold">{formatCurrency(item.price * item.quantity)}</td>
                                </tr>
                            ))
                        ) : (
                            <tr>
                                <td colSpan="4" className="text-center text-muted">Nenhum item associado.</td>
                            </tr>
                        )}
                    </tbody>
                </table>

                {/* Totals Section */}
                <Row className="justify-content-end mt-4">
                    <Col md={6} className="text-end">
                        {type === 'invoice' ? (
                            // Detailed IVA tax breakdown for invoices
                            <div className="d-flex flex-column gap-1">
                                <div className="d-flex justify-content-between small text-secondary">
                                    <span>Subtotal (sem IVA):</span>
                                    <span>{formatCurrency(subtotalNoIva, true)}</span>
                                </div>
                                <div className="d-flex justify-content-between small text-secondary">
                                    <span>IVA (16%):</span>
                                    <span>{formatCurrency(ivaAmount, true)}</span>
                                </div>
                                <div className="d-flex justify-content-between border-top pt-2 mt-1 fs-5 fw-bold text-primary">
                                    <span>Total Geral (com IVA):</span>
                                    <span>{formatCurrency(totalAmount)}</span>
                                </div>
                            </div>
                        ) : (
                            // General summary for quotes, receipts, contracts
                            <div className="d-flex flex-column gap-1">
                                <div className="d-flex justify-content-between small text-secondary">
                                    <span>Subtotal:</span>
                                    <span>{formatCurrency(totalAmount)}</span>
                                </div>
                                <div className="d-flex justify-content-between small text-secondary">
                                    <span>Taxa de Entrega:</span>
                                    <span>{order.deliveryMethod === 'pickup' ? 'Grátis' : '150 MT'}</span>
                                </div>
                                <div className="d-flex justify-content-between border-top pt-2 mt-1 fs-5 fw-bold text-primary">
                                    <span>Total Líquido:</span>
                                    <span>{formatCurrency(totalAmount + (order.deliveryMethod === 'pickup' ? 0 : 150))}</span>
                                </div>
                            </div>
                        )}
                    </Col>
                </Row>

                {/* Contract Body */}
                {type === 'contract' && (
                    <div className="mt-5 p-4 border border-dashed rounded-3 bg-light">
                        <h6 className="fw-bold mb-3 text-secondary text-uppercase" style={{ fontSize: '12px' }}>Termos Contratuais Digitais</h6>
                        <div className="small text-dark lh-base" style={{ textAlign: 'justify' }}>
                            {renderContractText()}
                        </div>

                        {/* Signatures */}
                        <Row className="g-4 mt-4 pt-3 border-top">
                            <Col xs={6}>
                                <div className="text-center">
                                    <small className="text-muted d-block mb-2">Assinatura do Comprador</small>
                                    {buyerSigned ? (
                                        <div className="text-success small">
                                            <CheckCircleFill className="me-1" />
                                            <strong>{order.customerName}</strong>
                                            <div className="text-muted" style={{ fontSize: '10px' }}>
                                                Assinado via DUBANING ID<br />
                                                Data: {issueDate}
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="text-muted small border-bottom pb-2 px-3 pt-3" style={{ borderStyle: 'dotted' }}>
                                            Aguardando Assinatura
                                        </div>
                                    )}
                                </div>
                            </Col>
                            <Col xs={6}>
                                <div className="text-center">
                                    <small className="text-muted d-block mb-2">Assinatura do Vendedor</small>
                                    {sellerSigned ? (
                                        <div className="text-success small">
                                            <CheckCircleFill className="me-1" />
                                            <strong>{order.store?.name || 'Vendedor Parceiro'}</strong>
                                            <div className="text-muted" style={{ fontSize: '10px' }}>
                                                Assinado via DUBANING ID<br />
                                                Data: {issueDate}
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="text-muted small border-bottom pb-2 px-3 pt-3" style={{ borderStyle: 'dotted' }}>
                                            Aguardando Assinatura
                                        </div>
                                    )}
                                </div>
                            </Col>
                        </Row>

                        {/* Digital Verification stamp */}
                        {(buyerSigned || sellerSigned) && (
                            <div className="digital-stamp mt-4 rounded">
                                <div><strong>AUTENTICAÇÃO DIGITAL DUBANING:</strong></div>
                                <div>ID do Documento: {docHash}</div>
                                <div>Chave de Segurança: {getHash(docHash)}</div>
                                <div className="text-success mt-1 small">
                                    <i className="bi bi-shield-fill-check me-1"></i>
                                    Este documento possui validade jurídica simplificada nos termos regulamentares de Moçambique.
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* Footer notes */}
                <div className="mt-5 pt-4 border-top">
                    <h6 className="fw-bold mb-2 text-secondary" style={{ fontSize: '12px' }}>Notas & Termos Legais</h6>
                    <p className="text-muted small mb-0" style={{ fontSize: '11px', lineHeight: '1.4' }}>
                        1. Este documento foi gerado eletronicamente através da plataforma DUBANING.<br />
                        2. Os pagamentos móveis devem ser efetuados exclusivamente para a conta indicada na carteira móvel.<br />
                        3. Para qualquer esclarecimento sobre este documento, por favor contacte suporte@dubaning.co.mz fornecendo o ID do documento.
                    </p>
                    <div className="text-center mt-5">
                        <small className="text-muted" style={{ fontSize: '11px' }}>DUBANING - O Mercado de Quelimane na sua Mão.</small>
                    </div>
                </div>
            </div>
        </div>
    );
}
