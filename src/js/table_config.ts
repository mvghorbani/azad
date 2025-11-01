/* Copyright(c) 2024 Philip Mulcahy. */

import * as azad_entity from './entity';
import * as azad_item from './item';
import * as azad_order from './order';
import * as colspec from './colspec';
import * as content_helpers from './content_helpers';
import * as datatable_wrap from './datatable_wrap';
import * as order_util from './order_util';
import * as settings from './settings';
import * as shipment from './shipment';
import * as urls from './url';
import * as util from './util';


export function getCols(table_type: string): Promise<colspec.ColSpec[]> {
  const waits: Promise<any>[] = [];
  const results: colspec.ColSpec[] = [];
  
  const cols: colspec.ColSpec[] = (table_type == 'orders') ?
    ORDER_COLS :
    (table_type == 'items') ?
      ITEM_COLS :
      (table_type == 'shipments') ?
        SHIPMENT_COLS :
        (() => {throw('unsupported table_type: ' + table_type);})();

  cols.forEach( col => {
    if (col?.sites?.test(urls.getSite()) ?? true) {
      const visible_promise = col.visibility ?
        col.visibility() :
        Promise.resolve(true);
      waits.push(visible_promise);
      visible_promise.then( visible => {
        if ( visible ) {
          results.push( col );
        }
      });
    }
  });

  /* eslint-disable */
  return Promise.all(waits).then( _ => results );
  /* eslint-enable */
}

const TAX_HELP = 'Caution: tax is often missing when not supplied by Amazon, cancelled, or pre-order.';

async function category_enabled(): Promise<boolean> {
  let show_category_in_items_view = true;
  try {
    show_category_in_items_view = await settings.getBoolean(
      'show_category_in_items_view');
  } catch(ex) {
    console.log(
      'category_enabled() caught', ex, ' - maybe it has never been set?');
  }
  return show_category_in_items_view;
}

async function shipment_info_enabled(): Promise<boolean> {
  const show_shipment_info = await settings.getBoolean('show_shipment_info');
  const preview_features_authorised = await settings.getBoolean(
    'preview_features_enabled');
  return show_shipment_info && preview_features_authorised;
}

const ORDER_COLS: colspec.ColSpec[] = [
  {
    field_name: 'order id',
    render_func: content_helpers.createLinkRenderer<azad_order.IOrder>(
      o => o.detail_url(),
      o => o.id()
    ),
    is_numeric: false,
  },
  {
    field_name: 'order url',
    value_promise_func_name: 'detail_url',
    is_numeric: false,
    hide_in_browser: true,
  },
  {
    field_name: 'items',
    render_func:
      async function(order: azad_entity.IEntity, td: HTMLElement) {
        const o = (order as azad_order.IOrder);
        const items = await azad_order.get_legacy_items(o);
        const linkItems = Object.entries(items)
          .filter(([title, _]) => Object.prototype.hasOwnProperty.call(items, title))
          .map(([title, url]) => ({ url, title: title + '; ' }));
        content_helpers.renderLinkList(td, linkItems);
        return null;
      },
    is_numeric: false,
  },
  // {
  //     field_name: 'shipment_derived_items',
  //     render_func: async function(
  //       order: azad_entity.IEntity,
  //       td: HTMLElement
  //     ) {
  //       const shipments = await (order as azad_order.IOrder).shipments();
  //       const items = shipments.map(s => s.items).flat();
  //       const ul = td.ownerDocument!.createElement('ul');
  //       td.textContent = '';
  //       td.appendChild(ul);
  //       items.forEach(items => {
  //         const li = td.ownerDocument!.createElement('li');
  //         ul.appendChild(li);
  //         const item_string = JSON.stringify(items);
  //         li.textContent = item_string;
  //       });
  //       return null;
  //     },
  //     is_numeric: false,
  // visibility: ()=>Promise.resolve(false),
  // },
  {
    field_name: 'item_reconciliation',
    render_func: async function(
      order: azad_entity.IEntity,
      td: HTMLElement,
    ) {
      const o = (order as azad_order.IOrder);
      const normalise_items = function(items: azad_item.IItem[]): Set<string> {
        return new Set(items.sort(
          (a: azad_item.IItem,
           b: azad_item.IItem) => a.description.localeCompare(b.description)
        ).map(item => item.description));
      };
      const shipments = await o.shipments();
      const merged_items = normalise_items(await o.item_list());
      const shipment_items = normalise_items(shipments.map(s => s.items).flat());

      const missing_in_merged = Array.from(shipment_items)
        .filter( i => !merged_items.has(i) );
      const missing_in_shipments = Array.from(merged_items)
        .filter( i => !shipment_items.has(i) );

      td.textContent = '';
      const { table, row } = content_helpers.createTable(td);
      content_helpers.populateTableCellList(row, missing_in_merged, 'missing from merged');
      content_helpers.populateTableCellList(row, missing_in_shipments, 'missing from shipments');
      return null;
    },
    is_numeric: false,
    visibility: ()=>Promise.resolve(false),
  }, {
    field_name: 'shipments',
    render_func: async function(order: azad_entity.IEntity, td: HTMLElement) {
      const shipments = await (order as azad_order.IOrder).shipments();
      const ul = content_helpers.replaceWithList(td);
      shipments.forEach(s => {
        const li = content_helpers.appendListItem(ul);
        const t = s.transaction;
        const html = 'delivered: ' + shipment.Delivered[s.delivered] +
          '; status: ' + s.status + (
            s.tracking_link != '' ?
              '; ' + util.safe_new_tab_link(s.tracking_link, 'tracking link') :
              ''
          ) + (
            t ?
              ('; transaction: ' + t.payment_amount + ' ' + t.info_string) :
              ''
          );
        li.innerHTML = html;
      });
      return null;
    },
    is_numeric: false,
    visibility: shipment_info_enabled,
  }, {
    field_name: 'to',
    value_promise_func_name: 'who',
    is_numeric: false,
  }, {
    field_name: 'date',
    render_func: content_helpers.createDateRenderer<azad_order.IOrder>(
      order => order.date()
    ),
    is_numeric: false,
  }, {
    field_name: 'total',
    value_promise_func_name: 'total',
    is_numeric: true,
  }, {
    field_name: 'shipping',
    value_promise_func_name: 'postage',
    is_numeric: true,
    help: 'If there are only N/A values in this column, your login session' +
      ' may have partially expired, meaning you (and the extension) cannot' +
      ' fetch order details. Try clicking on one of the order links in the' +
      ' left hand column and then retrying the extension button you' +
      ' clicked to get here.',
  }, {
    field_name: 'shipping_refund',
    value_promise_func_name: 'postage_refund',
    is_numeric: true,
    help: 'If there are only N/A values in this column, your login session' +
      ' may have partially expired, meaning you (and the extension) cannot' +
      ' fetch order details. Try clicking on one of the order links in the' +
      ' left hand column and then retrying the extension button you' +
      ' clicked to get here.',
  }, {
    field_name: 'gift',
    value_promise_func_name: 'gift',
    is_numeric: true,
  }, {
    field_name: 'VAT',
    value_promise_func_name: 'vat',
    is_numeric: true,
    help: TAX_HELP,
    sites: new RegExp('amazon(?!.com)'),
  }, {
    field_name: 'tax',
    value_promise_func_name: 'us_tax',
    is_numeric: true,
    help: TAX_HELP,
    sites: new RegExp('\\.com$'),
  }, {
    field_name: 'GST',
    value_promise_func_name: 'gst',
    is_numeric: true,
    help: TAX_HELP,
    sites: new RegExp('\\.ca$'),
  }, {
    field_name: 'PST',
    value_promise_func_name: 'pst',
    is_numeric: true,
    help: TAX_HELP,
    sites: new RegExp('\\.ca$'),
  }, {
    field_name: 'subscribe & save',
    value_promise_func_name: 'subscribe_and_save',
    is_numeric: true,
    sites: new RegExp('\\.(ca|.com|.co.uk)'),
  }, {
    field_name: 'refund',
    value_promise_func_name: 'refund',
    is_numeric: true,
  }, {
    field_name: 'payments',
    render_func: (order: azad_entity.IEntity, td: HTMLElement) => {
      return (order as azad_order.IOrder).payments().then( async payments => {
        const ul = content_helpers.replaceWithList(td);
        const detail_url = await (order as azad_order.IOrder).detail_url();
        payments.forEach( (payment: any) => {
          const li = content_helpers.appendListItem(ul);
          content_helpers.renderLink(li, detail_url, (payment ? payment : '-') + '; ');
        });
        datatable_wrap.invalidate();
        return null;
      });
    },
    is_numeric: false,
  }, {
    field_name: 'invoice',
    render_func: content_helpers.createOptionalLinkRenderer<azad_order.IOrder>(
      order => order.invoice_url()
    ),
    is_numeric: false,
    visibility: () => settings.getBoolean('show_invoice_links'),
  }
];

const ITEM_COLS: colspec.ColSpec[] = [
  {
    field_name: 'order id',
    render_func: content_helpers.createLinkRenderer<azad_item.IItem>(
      item => item.order_header.detail_url,
      item => item.order_header.id
    ),
    is_numeric: false,
  }, {
    field_name: 'order url',
    render_func: async function(
      entity: azad_entity.IEntity,
      td: HTMLElement
    ): Promise<null> {
      const item = entity as azad_item.IItem;
      td.innerHTML = item.order_header.detail_url;
      return Promise.resolve(null);
    },
    is_numeric: false,
    hide_in_browser: true,
  }, {
    field_name: 'order date',
    render_func: content_helpers.createDateRenderer<azad_item.IItem>(
      item => item.order_header.date
    ),
    is_numeric: false,
  }, {
    field_name: 'quantity',
    value_promise_func_name: 'quantity',
    is_numeric: false,
  }, {
    field_name: 'description',
    render_func: content_helpers.createLinkRenderer<azad_item.IItem>(
      item => item.url,
      item => item.description
    ),
    is_numeric: false,
  }, {
    field_name: 'item url',
    value_promise_func_name: 'url',
    is_numeric: false,
    hide_in_browser: true,
  }, {
    field_name: 'price',
    value_promise_func_name: 'price',
    is_numeric: false,
  }, {
    field_name: 'subscribe & save',
    value_promise_func_name: 'subscribe_and_save',
    is_numeric: true
  }, {
    field_name: 'ASIN',
    value_promise_func_name: 'asin',
    is_numeric: false,
  }, {
    field_name: 'category',
    value_promise_func_name: 'category',
    is_numeric: false,
    visibility: category_enabled,
  }, {
    field_name: 'delivered',
    render_func: content_helpers.createTextRenderer<order_util.IEnrichedItem>(
      async item => shipment.Delivered[(await item).shipment.delivered]
    ),
    is_numeric: false,
    visibility: shipment_info_enabled,
  }, {
    field_name: 'shipping status',
    render_func: content_helpers.createTextRenderer<order_util.IEnrichedItem>(
      async item => (await item).shipment.status
    ),
    is_numeric: false,
    visibility: shipment_info_enabled,
  }, {
    field_name: 'transaction',
    render_func: async function(item: azad_entity.IEntity, td: HTMLElement) {
      const ei = await (item as order_util.IEnrichedItem);
      const s = ei.shipment;
      const t = s.transaction;
      content_helpers.renderConditionalText(td, t != null, () =>
        t!.info_string + ': ' + t!.payment_amount
      );
      return null;
    },
    is_numeric: false,
    visibility: shipment_info_enabled,
  }, {
    field_name: 'tracking link',
    render_func: content_helpers.createOptionalLinkRenderer<order_util.IEnrichedItem>(
      async item => (await item).shipment.tracking_link
    ),
    is_numeric: false,
    visibility: shipment_info_enabled,
  }, {
    field_name: 'tracking id',
    render_func: content_helpers.createTextRenderer<order_util.IEnrichedItem>(
      async item => (await item).shipment.tracking_id
    ),
    is_numeric: false,
    visibility: shipment_info_enabled,
  }, {
    field_name: 'shipment id',
    render_func: content_helpers.createTextRenderer<order_util.IEnrichedItem>(
      item => item.shipment.shipment_id
    ),
    is_numeric: false,
    visibility: shipment_info_enabled,
  },
];

const SHIPMENT_COLS: colspec.ColSpec[] = [
  {
    field_name: 'shipment id',
    render_func: content_helpers.createTextRenderer<order_util.IEnrichedShipment>(
      shipment => shipment.shipment_id
    ),
    is_numeric: false,
    visibility: shipment_info_enabled,
  }, {
    field_name: 'order id',
    render_func: content_helpers.createLinkRenderer<order_util.IEnrichedShipment>(
      shipment => shipment.order.detail_url,
      shipment => shipment.order.id
    ),
    is_numeric: false,
  }, {
    field_name: 'order url',
    render_func: content_helpers.createTextRenderer<order_util.IEnrichedShipment>(
      shipment => shipment.order.detail_url
    ),
    is_numeric: false,
    hide_in_browser: true,
  }, {
    field_name: 'order date',
    render_func: content_helpers.createDateRenderer<order_util.IEnrichedShipment>(
      shipment => shipment.order.date
    ),
    is_numeric: false,
  }, {
    field_name: 'delivered',
    render_func: content_helpers.createTextRenderer<order_util.IEnrichedShipment>(
      s => shipment.Delivered[s.delivered]
    ),
    is_numeric: false,
    visibility: shipment_info_enabled,
  }, {
    field_name: 'shipping status',
    render_func: content_helpers.createTextRenderer<order_util.IEnrichedShipment>(
      async s => (await s).status
    ),
    is_numeric: false,
    visibility: shipment_info_enabled,
  }, {
    field_name: 'transaction',
    render_func: async function(item: azad_entity.IEntity, td: HTMLElement) {
      const s = await (item as order_util.IEnrichedShipment);
      const t = s.transaction;
      content_helpers.renderConditionalText(td, t != null, () =>
        t!.info_string + ': ' + t!.payment_amount
      );
      return null;
    },
    is_numeric: false,
    visibility: shipment_info_enabled,
  }, {
    field_name: 'tracking link',
    render_func: content_helpers.createOptionalLinkRenderer<order_util.IEnrichedShipment>(
      async s => (await s).tracking_link
    ),
    is_numeric: false,
    visibility: shipment_info_enabled,
  }, {
    field_name: 'tracking id',
    render_func: content_helpers.createTextRenderer<order_util.IEnrichedShipment>(
      async s => (await s).tracking_id
    ),
    is_numeric: false,
    visibility: shipment_info_enabled,
  },
];
