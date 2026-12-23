/**
 * Financial integrity hooks
 *
 * The app checks balances in the browser before writing, so two people paying at
 * the same time can both pass the check. These hooks repeat the checks on the
 * server, in the same transaction as the write.
 */

// A credit note can never be spent beyond its value
onRecordCreate((e) => {
  const app = e.app
  app.runInTransaction((txApp) => {
    e.app = txApp
    require(`${__hooks}/utils.js`).assertCreditAvailable(txApp, e.record)
    e.next()
  })
  e.app = app
}, 'credit_note_usage')

onRecordUpdate((e) => {
  const app = e.app
  app.runInTransaction((txApp) => {
    e.app = txApp
    require(`${__hooks}/utils.js`).assertCreditAvailable(txApp, e.record)
    e.next()
  })
  e.app = app
}, 'credit_note_usage')

// current_balance always comes from the ledger, whatever value the client sent
onRecordUpdate((e) => {
  const app = e.app
  app.runInTransaction((txApp) => {
    e.app = txApp
    const balance = require(`${__hooks}/utils.js`).calculateAccountBalance(txApp, e.record)
    e.record.set('current_balance', balance)
    e.next()
  })
  e.app = app
}, 'accounts')

// Refresh the affected accounts whenever the ledger changes
onRecordAfterCreateSuccess((e) => {
  require(`${__hooks}/utils.js`).refreshAccountBalances(e.app, [e.record.getString('account')])
  e.next()
}, 'account_transactions')

onRecordAfterUpdateSuccess((e) => {
  require(`${__hooks}/utils.js`).refreshAccountBalances(e.app, [
    e.record.getString('account'),
    e.record.original().getString('account')
  ])
  e.next()
}, 'account_transactions')

onRecordAfterDeleteSuccess((e) => {
  require(`${__hooks}/utils.js`).refreshAccountBalances(e.app, [e.record.getString('account')])
  e.next()
}, 'account_transactions')
