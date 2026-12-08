import { test, expect } from '@playwright/test';

/**
 * Автотесты платёжного модуля «Кедр-lite».
 *
 * Набор специально разделён на два вида:
 *  - зелёный тест  — штатный сценарий оплаты (должен проходить);
 *  - красный тест  — воспроизводит найденный баг (должен падать, пока баг не исправлен).
 *
 * Селекторы вынесены в константы, чтобы при смене вёрстки править их в одном месте.
 */
const SEL = {
  payButton: '[data-testid="pay-submit"]',
  retryButton: '[data-testid="pay-retry"]',
  amount: '[data-testid="pay-amount"]',
  cardNumber: '[data-testid="card-number"]',
  status: '[data-testid="pay-status"]',
  error: '[data-testid="pay-error"]',
  operations: '[data-testid="operations-row"]',
};

test.describe('Кедр-lite: платёжный модуль', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/pay');
    await expect(page.locator(SEL.payButton)).toBeVisible();
  });

  test('SMOKE: оплата проходит по штатному сценарию', async ({ page }) => {
    await page.locator(SEL.amount).fill('100');
    await page.locator(SEL.cardNumber).fill('4111111111111111');
    await page.locator(SEL.payButton).click();

    await expect(page.locator(SEL.status)).toHaveText(/успешно/i);
    await expect(page.locator(SEL.operations)).toHaveCount(1);
  });

  test('BUG: повторная отправка формы не должна создавать второе списание', async ({ page }) => {
    await page.locator(SEL.amount).fill('100');
    await page.locator(SEL.cardNumber).fill('4111111111111111');

    // Клиент нажал «Оплатить», получил таймаут и повторил платёж (retry).
    await page.locator(SEL.payButton).click();
    await expect(page.locator(SEL.status)).toHaveText(/успешно|ошибка/i);

    await page.locator(SEL.retryButton).click();
    await expect(page.locator(SEL.status)).toHaveText(/успешно/i);

    // Ожидаем ровно одну операцию по платежу, фактически появляется две — тест красный.
    await expect(page.locator(SEL.operations)).toHaveCount(1);
  });

  test('Ошибка провайдера показывается пользователю и не создаёт списание', async ({ page }) => {
    await page.route('**/api/pay', (route) =>
      route.fulfill({ status: 502, body: JSON.stringify({ error: 'provider_error' }) }),
    );

    await page.locator(SEL.amount).fill('100');
    await page.locator(SEL.cardNumber).fill('4111111111111111');
    await page.locator(SEL.payButton).click();

    await expect(page.locator(SEL.error)).toBeVisible();
    await expect(page.locator(SEL.operations)).toHaveCount(0);
  });

  test('Валидация: пустая сумма не отправляет платёж', async ({ page }) => {
    await page.locator(SEL.cardNumber).fill('4111111111111111');
    await page.locator(SEL.payButton).click();

    await expect(page.locator(SEL.error)).toContainText(/сумм/i);
    await expect(page.locator(SEL.operations)).toHaveCount(0);
  });
});
