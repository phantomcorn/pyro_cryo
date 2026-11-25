// Wallet connection for the checkout page.
// Uses EIP-6963 discovery so several installed wallets (MetaMask, Phantom, ...) can coexist:
// each one announces itself and the buyer picks which to use. Falls back to window.ethereum
// for older wallets that don't announce.
//
// The chosen wallet is exposed as window.pyroWallet = { provider, account, name }.
// The pay script uses window.pyroWallet.provider instead of window.ethereum.

const wallets = new Map() // rdns -> { info: { name, icon, rdns, uuid }, provider }
window.pyroWallet = { provider: null, account: null, name: null }

window.addEventListener('eip6963:announceProvider', (event) => {
    const { info, provider } = event.detail
    wallets.set(info.rdns, { info, provider })
})
window.dispatchEvent(new Event('eip6963:requestProvider'))

const short = (addr) => addr.slice(0, 6) + '…' + addr.slice(-4)

function showConnected() {
    const { name, account } = window.pyroWallet
    const label = document.getElementById('walletAddress')
    label.innerText = account ? `${name} · ${short(account)}` : 'Not connected'
    label.title = account ?? ''
    document.getElementById('connectButton').innerText = account ? 'Switch wallet' : 'Connect Wallet'
}

async function connectWith({ info, provider }) {
    try {
        const accounts = await provider.request({ method: 'eth_requestAccounts' })
        window.pyroWallet = { provider, account: accounts[0] ?? null, name: info.name }
        hidePicker()
        showConnected()
        // Keep the UI in sync if the buyer switches accounts inside the wallet.
        provider.on?.('accountsChanged', (accs) => {
            if (window.pyroWallet.provider !== provider) return
            window.pyroWallet.account = accs[0] ?? null
            showConnected()
        })
    } catch (error) {
        console.error(`${info.name}: connection rejected or failed`, error)
        alert(`${info.name}: connection rejected.`)
    }
}

function hidePicker() {
    document.getElementById('walletPicker')?.remove()
}

function showPicker(list) {
    hidePicker()
    const picker = document.createElement('div')
    picker.id = 'walletPicker'
    picker.setAttribute('role', 'group')
    picker.setAttribute('aria-label', 'Choose a wallet')
    for (const wallet of list) {
        const btn = document.createElement('button')
        btn.type = 'button'
        btn.className = 'wallet-option'
        if (wallet.info.icon) {
            const img = document.createElement('img')
            img.src = wallet.info.icon // data: URI supplied by the wallet itself
            img.alt = ''
            btn.append(img)
        }
        btn.append(wallet.info.name)
        btn.addEventListener('click', () => connectWith(wallet))
        picker.append(btn)
    }
    document.getElementById('connectButton').parentElement.append(picker)
    picker.querySelector('button')?.focus()
}

// Called by the Connect button. Several wallets: show a picker. One: connect straight away.
async function connectWallet() {
    const list = [...wallets.values()]
    if (list.length > 1) return showPicker(list)
    if (list.length === 1) return connectWith(list[0])
    if (typeof window.ethereum !== 'undefined') {
        return connectWith({ info: { name: 'Browser wallet' }, provider: window.ethereum })
    }
    alert('No Ethereum wallet found. Install MetaMask or Phantom to pay.')
}
