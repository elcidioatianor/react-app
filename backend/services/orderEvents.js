const { OrderEvent, Notification, Store } = require('../database/models');

const STATUS_LABELS = {
    novo: 'Pedido recebido',
    confirmado: 'Pedido confirmado pelo vendedor',
    preparacao: 'Em preparação',
    enviado: 'Entregue à transportadora',
    em_rota: 'Saiu para entrega',
    entregue: 'Entregue',
    cancelado: 'Pedido cancelado',
};

const BUYER_MESSAGES = {
    confirmado: 'O vendedor confirmou o seu pedido e vai prepará-lo.',
    preparacao: 'O seu pedido está a ser embalado.',
    enviado: 'O seu pedido está a caminho. Acompanhe o envio com o código de rastreio.',
    em_rota: 'O estafeta saiu para entregar o seu pedido. Tenha o código de entrega à mão.',
    entregue: 'O seu pedido foi entregue. Avalie os produtos e ajude outros compradores!',
    cancelado: 'O seu pedido foi cancelado.',
};

async function notify(userId, { type = 'info', title, body, link }, options = {}) {
    if (!userId) return null;
    return Notification.create({ userId, type, title, body, link }, options);
}

/** Regista um evento na linha do tempo e notifica as partes. */
async function recordEvent(order, { status, title, note, location, lat, lng, actorRole = 'system' }, options = {}) {
    const event = await OrderEvent.create({
        orderId: order.id,
        status: status || order.status,
        title: title || STATUS_LABELS[status || order.status] || 'Actualização',
        note, location, lat, lng, actorRole,
    }, options);

    if (status && BUYER_MESSAGES[status] && actorRole !== 'buyer') {
        await notify(order.buyerId, {
            type: 'shipping',
            title: `Pedido #${order.id}: ${STATUS_LABELS[status]}`,
            body: note ? `${BUYER_MESSAGES[status]} ${note}` : BUYER_MESSAGES[status],
            link: `/account/orders/${order.id}`,
        }, options);
    }
    if (status === 'cancelado' && actorRole === 'buyer') {
        const store = await Store.findByPk(order.storeId, { transaction: options.transaction });
        if (store) await notify(store.ownerId, { type: 'order', title: `Pedido #${order.id} cancelado pelo cliente`, body: note, link: '/seller/orders' }, options);
    }
    return event;
}

module.exports = { recordEvent, notify, STATUS_LABELS };
