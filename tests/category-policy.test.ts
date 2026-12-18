import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { approvedMappingByLabel, approvedCategoryLabels, filterPublicDirectory } from '../lib/category-policy.mjs';

const mappings = [
  { source_label: 'Coffee', approved_parent: 'food', review_status: 'approved' },
  { source_label: 'Bakery', approved_parent: 'food', review_status: 'approved' },
  { source_label: 'Rejected suggestion', approved_parent: null, review_status: 'rejected' },
  { source_label: 'Pending suggestion', approved_parent: 'food', review_status: 'pending' },
  { source_label: 'Needs custom', approved_parent: null, review_status: 'needs_custom' },
  { source_label: 'Invalid parent', approved_parent: 'invalid', review_status: 'approved' },
];

test('published eligible listing remains public with only explicitly approved labels', () => {
  const original = [
    { id: 'mixed', category_labels: ['Coffee', 'Pending suggestion', 'Rejected suggestion', 'Coffee', 'Bakery'] },
    { id: 'all-rejected', category_labels: ['Rejected suggestion', 'Unknown'] },
    { id: 'all-pending', category_labels: ['Pending suggestion', 'Needs custom'] },
    { id: 'invalid-parent', category_labels: ['Invalid parent'] },
    { id: 'empty', category_labels: [] },
    { id: 'missing', category_labels: null },
    { id: 'valid', category_labels: ['Coffee'] }
  ];
  const result = filterPublicDirectory(original, mappings);
  assert.equal(result.count, 2);
  assert.deepEqual(result.listings.map(row => [row.id, row.category_labels]),
    [['mixed', ['Coffee', 'Bakery']], ['valid', ['Coffee']]]);
  assert.deepEqual(result.category_mappings, [
    { source_label: 'Coffee', approved_parent: 'food' },
    { source_label: 'Bakery', approved_parent: 'food' }
  ]);
  assert.equal(original[0].category_labels.length, 5, 'private source labels unchanged');
});

test('only exact, explicitly approved, supported parent mappings count toward eligibility', () => {
  const approved = approvedMappingByLabel(mappings);
  assert.deepEqual(approvedCategoryLabels(['coffee', 'Coffee ', 'Coffee', 'Coffee'], approved), ['Coffee']);
  assert.deepEqual(approvedCategoryLabels(['Pending suggestion', 'Rejected suggestion', 'Unknown', 'Invalid parent'], approved), []);
});

test('public route retains publication/billing/privacy gates and no longer caches moderation', () => {
  const source = readFileSync(new URL('../api/directory.mjs', import.meta.url), 'utf8');
  assert.match(source, /publication_status='published' AND billing_status='source_method_present'/);
  assert.match(source, /CASE WHEN show_street_address THEN street_address ELSE NULL END/);
  assert.match(source, /filterPublicDirectory\(rows, categoryMappings\)/);
  assert.match(source, /'Cache-Control', 'no-store'/);
});

test('manual publish guard requires prior approval, billing method, and one approved label atomically', () => {
  const source = readFileSync(new URL('../api/admin/listings.mjs', import.meta.url), 'utf8');
  assert.match(source, /UPDATE business_listings AS b SET publication_status='published'/);
  assert.match(source, /b\.publication_status='approved' AND b\.billing_status='source_method_present' AND EXISTS/);
  assert.match(source, /c\.source_label=ANY\(b\.category_labels\) AND c\.review_status='approved' AND c\.approved_parent=ANY/);
  assert.match(source, /approved_category_count: labels.length/);
});
