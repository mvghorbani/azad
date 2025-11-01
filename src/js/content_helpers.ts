/* Copyright(c) 2024 Philip Mulcahy. */

/**
 * Content Helpers - Compact utilities for DOM manipulation and content rendering
 * This module provides reusable helper functions to reduce code duplication
 * while preserving all nuances and behavior of the original implementation.
 */

import * as util from './util';

/**
 * DOM Creation Helpers
 */

// Creates an element with the document from the reference element
export function createElement(refElement: HTMLElement, tagName: string): HTMLElement {
  return refElement.ownerDocument!.createElement(tagName);
}

// Creates and appends a list item to a parent ul element
export function appendListItem(ul: HTMLElement, content?: string): HTMLElement {
  const li = createElement(ul, 'li');
  ul.appendChild(li);
  if (content !== undefined) {
    li.textContent = content;
  }
  return li;
}

// Creates a ul element and appends it to a parent
export function createList(parent: HTMLElement): HTMLElement {
  const ul = createElement(parent, 'ul');
  parent.appendChild(ul);
  return ul;
}

// Clears element content and creates a list inside it
export function replaceWithList(element: HTMLElement): HTMLElement {
  element.textContent = '';
  return createList(element);
}

/**
 * Link Rendering Helpers
 */

// Sets innerHTML to a safe link
export function renderLink(element: HTMLElement, url: string, title: string): void {
  element.innerHTML = util.safe_new_tab_link(url, title);
}

// Sets innerHTML to a safe link or clears if url is empty/null
export function renderOptionalLink(element: HTMLElement, url: string | null, title?: string): void {
  if (url && url !== '') {
    element.innerHTML = util.safe_new_tab_link(url, title || url);
  } else {
    element.textContent = '';
  }
}

/**
 * Date Rendering Helpers
 */

// Renders a date or '?' if null
export function renderDate(element: HTMLElement, date: Date | null): void {
  element.innerHTML = date ? util.dateToDateIsoString(date) : '?';
}

/**
 * List Rendering Helpers
 */

// Renders a list of links
export function renderLinkList(
  parent: HTMLElement,
  items: { url: string; title: string }[]
): void {
  const ul = replaceWithList(parent);
  items.forEach(item => {
    const li = appendListItem(ul);
    renderLink(li, item.url, item.title);
  });
}

/**
 * Table Rendering Helpers
 */

// Creates a simple table structure
export function createTable(parent: HTMLElement): { table: HTMLElement; row: HTMLElement } {
  const table = createElement(parent, 'table');
  const row = createElement(parent, 'row');
  parent.appendChild(table);
  table.appendChild(row);
  return { table, row };
}

/**
 * Render Function Factories
 * These create commonly-used render functions with consistent behavior
 */

// Factory for rendering a simple link from entity properties
export function createLinkRenderer<T>(
  getUrl: (entity: T) => string | Promise<string>,
  getTitle: (entity: T) => string | Promise<string>
) {
  return async function(entity: any, td: HTMLElement): Promise<null> {
    const url = await getUrl(entity as T);
    const title = await getTitle(entity as T);
    renderLink(td, url, title);
    return null;
  };
}

// Factory for rendering a simple text value
export function createTextRenderer<T>(
  getValue: (entity: T) => string | Promise<string>
) {
  return async function(entity: any, td: HTMLElement): Promise<null> {
    td.textContent = await getValue(entity as T);
    return null;
  };
}

// Factory for rendering an optional link
export function createOptionalLinkRenderer<T>(
  getUrl: (entity: T) => string | null | Promise<string | null>,
  getTitle?: (entity: T) => string | Promise<string>
) {
  return async function(entity: any, td: HTMLElement): Promise<null> {
    const url = await getUrl(entity as T);
    const title = getTitle ? await getTitle(entity as T) : url;
    renderOptionalLink(td, url, title || undefined);
    return null;
  };
}

// Factory for rendering a date
export function createDateRenderer<T>(
  getDate: (entity: T) => Date | null | Promise<Date | null>
) {
  return async function(entity: any, td: HTMLElement): Promise<null> {
    const date = await getDate(entity as T);
    renderDate(td, date);
    return null;
  };
}

/**
 * Conditional Rendering Helpers
 */

// Renders text or clears element based on condition
export function renderConditionalText(
  element: HTMLElement,
  condition: boolean,
  getText: () => string
): void {
  if (condition) {
    element.textContent = getText();
  } else {
    element.textContent = '';
  }
}

/**
 * Nested Table Helpers
 */

// Populates a list within a table cell
export function populateTableCellList(
  row: HTMLElement,
  items: string[],
  header: string
): void {
  const doc = row.ownerDocument!;
  const td = doc.createElement('td');
  row.appendChild(td);
  const ul = doc.createElement('ul');
  td.appendChild(ul);

  const appendItem = (s: string) => {
    const li = doc.createElement('li');
    li.textContent = s;
    ul.appendChild(li);
  };

  appendItem(header);
  items.forEach(appendItem);
}
