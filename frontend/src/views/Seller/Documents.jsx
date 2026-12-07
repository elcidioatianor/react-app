import { Container, Card, Table, Button, Badge, Form, InputGroup, Spinner } from "react-bootstrap";
import { FileEarmarkText, Download, Search, Filter, Eye } from "react-bootstrap-icons";
import { useState, useEffect } from "react";
import { useApi } from "../../hooks/useApi";
import { formatCurrency } from "../../services/format";
import { useNavigate } from "react-router-dom";

export function Documents() {
    const api = useApi();
    const navigate = useNavigate();
    const [searchTerm, setSearchTerm] = useState("");
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchOrders = async () => {
            try {
                const res = await api.get('/orders/store');
                if (res && res.data) {
                    setOrders(res.data);
                }
            } catch (error) {
                console.error("Erro ao carregar documentos da loja:", error);
            } finally {
                setLoading(false);
            }
        };
        fetchOrders();
    }, []);

    // Map orders to various documents dynamically
    const documents = [];
    orders.forEach(order => {
        // Cotação
        documents.push({
            id: `QT-${1000 + order.id}`,
            orderId: order.id,
            typeId: 'quote',
            type: 'Cotação',
            client: order.customerName || 'Cliente',
            date: order.createdAt ? new Date(order.createdAt).toLocaleDateString('pt-MZ') : '',
            amount: order.total,
            status: order.status === 'cancelado' ? 'cancelled' : 'pending'
        });

        // Fatura
        documents.push({
            id: `FT-${1000 + order.id}`,
            orderId: order.id,
            typeId: 'invoice',
            type: 'Fatura',
            client: order.customerName || 'Cliente',
            date: order.createdAt ? new Date(order.createdAt).toLocaleDateString('pt-MZ') : '',
            amount: order.total,
            status: order.status === 'entregue' ? 'paid' : order.status === 'cancelado' ? 'cancelled' : 'pending'
        });

        // Recibo (Se pago / entregue)
        if (order.status === 'entregue') {
            documents.push({
                id: `REC-${1000 + order.id}`,
                orderId: order.id,
                typeId: 'receipt',
                type: 'Recibo',
                client: order.customerName || 'Cliente',
                date: order.createdAt ? new Date(order.createdAt).toLocaleDateString('pt-MZ') : '',
                amount: order.total,
                status: 'paid'
            });
        }
    });

    const filteredDocs = documents.filter(doc => 
        doc.id.toLowerCase().includes(searchTerm.toLowerCase()) ||
        doc.client.toLowerCase().includes(searchTerm.toLowerCase()) ||
        doc.type.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <Container fluid className="px-0">
            <h4 className="fw-bold mb-4">Documentos Comerciais</h4>

            <Card className="border-0 shadow-sm">
                <Card.Body>
                    <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
                        <InputGroup style={{ maxWidth: '300px' }}>
                            <InputGroup.Text className="bg-white border-end-0">
                                <Search className="text-muted" />
                            </InputGroup.Text>
                            <Form.Control
                                placeholder="Buscar documento..."
                                className="border-start-0 ps-0"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </InputGroup>

                        <div className="d-flex gap-2">
                            <Button variant="outline-secondary">
                                <Filter /> Filtrar
                            </Button>
                        </div>
                    </div>

                    {loading ? (
                        <div className="text-center py-5">
                            <Spinner animation="border" variant="primary" />
                            <p className="text-muted mt-2">A carregar documentos...</p>
                        </div>
                    ) : filteredDocs.length > 0 ? (
                        <div className="table-responsive">
                            <Table hover className="align-middle">
                                <thead className="bg-light">
                                    <tr>
                                        <th className="border-0 ps-3">ID</th>
                                        <th className="border-0">Tipo</th>
                                        <th className="border-0">Cliente</th>
                                        <th className="border-0">Data</th>
                                        <th className="border-0 text-end">Valor</th>
                                        <th className="border-0 text-center">Status</th>
                                        <th className="border-0 text-end pe-3">Ações</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredDocs.map(doc => (
                                        <tr key={doc.id}>
                                            <td className="ps-3 fw-bold text-primary">{doc.id}</td>
                                            <td>
                                                <Badge bg="light" text="dark" className="border">
                                                    {doc.type}
                                                </Badge>
                                            </td>
                                            <td>{doc.client}</td>
                                            <td>{doc.date}</td>
                                            <td className="text-end fw-bold">{formatCurrency(doc.amount)}</td>
                                            <td className="text-center">
                                                <Badge bg={doc.status === 'paid' ? 'success' : doc.status === 'cancelled' ? 'danger' : 'warning'}>
                                                    {doc.status === 'paid' ? 'Pago' : doc.status === 'cancelled' ? 'Cancelado' : 'Pendente'}
                                                </Badge>
                                            </td>
                                            <td className="text-end pe-3">
                                                <Button 
                                                    variant="link" 
                                                    className="text-primary p-1 me-2" 
                                                    title="Visualizar"
                                                    onClick={() => navigate(`/orders/${doc.orderId}/document?type=${doc.typeId}`)}
                                                >
                                                    <Eye size={18} />
                                                </Button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </Table>
                        </div>
                    ) : (
                        <div className="text-center py-5">
                            <FileEarmarkText size={48} className="text-muted mb-3" />
                            <p className="text-muted">Nenhum documento encontrado.</p>
                        </div>
                    )}
                </Card.Body>
            </Card>
        </Container>
    );
}
