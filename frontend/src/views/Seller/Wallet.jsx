import { useState, useEffect } from "react";
import { Container, Row, Col, Card, Button, Table, Badge, Spinner } from "react-bootstrap";
import { Wallet2, ArrowUpRight, ClockHistory } from "react-bootstrap-icons";
import { useApi } from "../../hooks/useApi";
import { formatCurrency } from "../../services/format";

export function Wallet() {
    const api = useApi();
    const [balance, setBalance] = useState({
        available: 0,
        pending: 0,
        total_withdrawn: 0
    });
    const [transactions, setTransactions] = useState([]);
    const [loading, setLoading] = useState(true);

    const loadWalletData = async () => {
        try {
            const res = await api.get('/stores/wallet');
            if (res && res.data) {
                setBalance(res.data.balance);
                setTransactions(res.data.transactions);
            }
        } catch (error) {
            console.error("Erro ao carregar dados do financeiro:", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadWalletData();
    }, []);

    const handleWithdraw = () => {
        alert("Funcionalidade de levantamento em breve! Os seus fundos acumulados estão seguros.");
    };

    if (loading) {
        return (
            <Container className="text-center py-5">
                <Spinner animation="border" variant="primary" />
                <p className="text-muted mt-2">A carregar informações financeiras...</p>
            </Container>
        );
    }

    return (
        <Container fluid className="px-0">
            <h4 className="fw-bold mb-4">Financeiro</h4>

            <Row className="g-4 mb-4">
                <Col md={4}>
                    <Card className="border-0 shadow-sm bg-primary text-white h-100">
                        <Card.Body>
                            <div className="d-flex justify-content-between align-items-start mb-3">
                                <div>
                                    <h6 className="opacity-75 mb-1">Saldo Disponível</h6>
                                    <h2 className="fw-bold mb-0">{formatCurrency(balance.available)}</h2>
                                </div>
                                <Wallet2 size={24} />
                            </div>
                            <Button variant="light" className="w-100 text-primary fw-bold" onClick={handleWithdraw}>
                                Solicitar Levantamento
                            </Button>
                        </Card.Body>
                    </Card>
                </Col>
                <Col md={4}>
                    <Card className="border-0 shadow-sm h-100">
                        <Card.Body>
                            <div className="d-flex justify-content-between align-items-center mb-3">
                                <div>
                                    <h6 className="text-muted mb-1">Pendente</h6>
                                    <h3 className="fw-bold mb-0">{formatCurrency(balance.pending)}</h3>
                                </div>
                                <div className="p-3 rounded-circle bg-warning bg-opacity-10 text-warning">
                                    <ClockHistory size={24} />
                                </div>
                            </div>
                            <small className="text-muted">Valores de vendas recentes ainda não liberados.</small>
                        </Card.Body>
                    </Card>
                </Col>
                <Col md={4}>
                    <Card className="border-0 shadow-sm h-100">
                        <Card.Body>
                            <div className="d-flex justify-content-between align-items-center mb-3">
                                <div>
                                    <h6 className="text-muted mb-1">Total Levantado</h6>
                                    <h3 className="fw-bold mb-0">{formatCurrency(balance.total_withdrawn)}</h3>
                                </div>
                                <div className="p-3 rounded-circle bg-success bg-opacity-10 text-success">
                                    <ArrowUpRight size={24} />
                                </div>
                            </div>
                            <small className="text-muted">Total transferido para sua conta M-Pesa/Banco.</small>
                        </Card.Body>
                    </Card>
                </Col>
            </Row>

            <Card className="border-0 shadow-sm">
                <Card.Header className="bg-white border-bottom py-3">
                    <h5 className="mb-0 fw-bold">Histórico de Transações</h5>
                </Card.Header>
                <Card.Body className="p-0">
                    {transactions.length > 0 ? (
                        <div className="table-responsive">
                            <Table hover className="mb-0 align-middle">
                                <thead className="bg-light">
                                    <tr>
                                        <th className="border-0 ps-4">Data</th>
                                        <th className="border-0">Descrição</th>
                                        <th className="border-0 text-end">Valor</th>
                                        <th className="border-0 text-center pe-4">Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {transactions.map(t => (
                                        <tr key={t.id}>
                                            <td className="ps-4">{t.date}</td>
                                            <td>{t.type}</td>
                                            <td className="text-end fw-bold text-success">
                                                +{formatCurrency(t.amount)}
                                            </td>
                                            <td className="text-center pe-4">
                                                <Badge bg={t.status === 'completed' ? 'success' : t.status === 'cancelled' ? 'danger' : 'warning'} className="bg-opacity-10 text-capitalize" style={{ color: t.status === 'completed' ? 'green' : t.status === 'cancelled' ? 'red' : 'orange' }}>
                                                    {t.status === 'completed' ? 'Concluído' : t.status === 'cancelled' ? 'Cancelado' : 'Processando'}
                                                </Badge>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </Table>
                        </div>
                    ) : (
                        <div className="text-center py-5">
                            <Wallet2 size={48} className="text-muted mb-3" />
                            <p className="text-muted mb-0">Nenhuma transação registada.</p>
                        </div>
                    )}
                </Card.Body>
            </Card>
        </Container>
    );
}
