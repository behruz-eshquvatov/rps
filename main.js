const toHex = bytes => Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
async function signMove(keyBytes, message) {
    const key = await crypto.subtle.importKey('raw', keyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    return toHex(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message))))
}
async function verifyMove(keyHex, message, commitment) {
    const bytes = Uint8Array.from(keyHex.match(/../g), pair => parseInt(pair, 16))
    const key = await crypto.subtle.importKey('raw', bytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['verify'])
    const signature = Uint8Array.from(commitment.match(/../g), pair => parseInt(pair, 16))
    return crypto.subtle.verify('HMAC', key, signature, new TextEncoder().encode(message))
}
class Card {
    constructor(name, id = crypto.randomUUID()) {
        this.id = id;
        this.name = name;
        this.beats = [];
        this.loses_to = [];
    }

    change_name(name) {
        this.name = name;
    }

    set_matchups(beats, loses_to) {
        this.beats = beats;
        this.loses_to = loses_to;
    }
}

class Player {
    constructor(is_human = false) {
        this.human = is_human;
    }

    random_card(cards) {
        const idx = Math.floor(Math.random() * cards.length);
        return cards[idx];
    }
}

class Rules{
    constructor(){
        this.rounds = 3
    }
    setRounds(rs){
        if (!Number.isInteger(rs)) return
        if (rs < 3) return
        if (rs % 2 === 0){
            this.rounds = rs+1
            return
        }
        this.rounds = rs
    }
    increment() {this.rounds+=2}
    decrement() {
        if (this.rounds <= 3) return
        this.rounds-=2
    }
    apply_matchups(cards) {
        const len = cards.length
        const span = (len - 1) / 2
        cards.forEach((card, idx) => {
            const beats = []
            const losesTo = []

            for (let step = 1; step <= span; step++) {
                const next = (idx + step) % len
                const prev = (idx - step + len) % len
                beats.push(cards[prev])
                losesTo.push(cards[next])
            }

            card.set_matchups(beats, losesTo)
        });
    }
    round_result(h_card, c_card, cards){
        if (h_card.id === c_card.id) return 'draw'
        return h_card.beats.includes(c_card) ? 'win' : 'lose'
    }
}

class GameProcess{
    constructor(rules, players, cards) {
        this.rules = rules
        this.players = players
        this.cards = cards
        this.rules.apply_matchups(cards)
        this.results = {'w': 0, 'l':0}
    }
    get_human(){
        return this.players.find(player => player.human)
    }
    get_computer(){
        return this.players.find(player => !player.human)
    }
    _reset_matchup(){
        this.results = {'w': 0, 'l':0}
    }
    async start_round(){
        this.pendingRound = null
        if (this.rules.rounds <= 0 || this.cards.length % 2 === 0) return
        const c_card = this.get_computer().random_card(this.cards)
        const key = crypto.getRandomValues(new Uint8Array(32))
        const message = c_card.name
        const hmac = await signMove(key, message)
        this.pendingRound = { c_card, key: toHex(key), message, hmac }
        return hmac
    }
    play_round(h_cardID){
        const h_card = this.cards.find(card => card.id === h_cardID)
        if (!h_card || this.rules.rounds <= 0 || !this.pendingRound) return
        const { c_card, key, message, hmac } = this.pendingRound
        this.pendingRound = null
        const r = this.rules.round_result(h_card, c_card, this.cards)
        if (r === 'win') this.results.w += 1
        else if (r === 'lose') this.results.l += 1
        this.rules.rounds -= 1
        return { human_card: h_card, computer_card: c_card, result: r, key, message, hmac }
    }
}
class Game {
    constructor() {
        this.cards = [
             new Card('rock'),
             new Card('paper'),
             new Card('scissors'),
        ]
        this._nice_names = ['osiris', 'fire', 'borg', 'earth', 'water', 'air']
        this.players = [
            new Player(true),
            new Player(false),
        ]
        this.rules = new Rules()
    }
    add_random_card() {
        if (this._nice_names.length === 0) return
        const picked_n = this._nice_names[Math.floor(Math.random()*this._nice_names.length)]
        this._nice_names = this._nice_names.filter(n => n !== picked_n)
        this.cards.push(new Card(picked_n))
        this.rules.apply_matchups(this.cards)
    }
    remove_card(cardID) {
        const card = this.cards.find(card => card.id === cardID)
        if (!card) return
        this._nice_names.push(card.name)
        this.cards = this.cards.filter(c => c.id !== card.id)
        this.rules.apply_matchups(this.cards)
    }
    change_random_card(cardID) {
        const card = this.cards.find(card => card.id === cardID)
        if (!card || this._nice_names.length===0) return
        const picked_n = this._nice_names[Math.floor(Math.random()*this._nice_names.length)]
        this._nice_names.push(card.name)
        this._nice_names = this._nice_names.filter(n => n !== picked_n)
        card.change_name(picked_n)
        this.rules.apply_matchups(this.cards)
    }
    reorder(cardID, pos){
        const current_idx = this.cards.findIndex(c=>c.id === cardID)
        if (current_idx === -1) return
        const card = this.cards[current_idx]
        let cards = this.cards.filter(c => c.id !== cardID)
        let target_idx = Math.max(0, Math.min(cards.length, pos-1))
        this.cards = [...cards.slice(0, target_idx), card, ...cards.slice(target_idx)]
        this.rules.apply_matchups(this.cards)
    }
    start(){
        return new GameProcess(this.rules, this.players, this.cards)
    }
}

const buttonClasses = 'border-3 border-ink bg-surface px-[22px] py-3 text-[1.15rem] font-semibold uppercase shadow-[4px_4px_0_0_#3a2415] cursor-pointer transition-[transform,box-shadow] duration-[60ms] ease-[steps(2)] active:translate-[2px] active:shadow-[2px_2px_0_0_#3a2415] disabled:opacity-45 disabled:cursor-not-allowed aria-pressed:bg-selected aria-pressed:outline-2 aria-pressed:outline-win'
const cardClasses = 'card flex w-[160px] min-w-0 min-h-[110px] shrink-0 basis-[160px] items-center justify-center border-3 border-ink bg-surface px-6 py-5 shadow-[6px_6px_0_0_#3a2415] [overflow-wrap:anywhere] data-[selected=true]:bg-selected max-[480px]:w-[90px] max-[480px]:basis-[90px] max-[480px]:min-h-20 max-[480px]:p-3'
const cardLabelClasses = 'text-[1.6rem] font-semibold uppercase tracking-[1px] max-[480px]:text-[1.1rem]'

const game = new Game()
const process = game.start()
let matchRounds = game.rules.rounds
const board = document.querySelector('#card-board')
const botBoard = document.querySelector('#bot-board')
const dialog = document.querySelector('#settings-dialog')
const addPair = document.querySelector('#btn-add-pair')
const removePair = document.querySelector('#btn-remove-pair')
const roundsInput = document.querySelector('#rounds-input')
const settingsCards = document.querySelector('#settings-cards')
const cardNameInput = document.querySelector('#card-name')
let selectedCardId = game.cards[0].id
let reordering = false
let draggedCardId = null
let preparationId = 0
let preparingRound = false
const commitmentText = document.querySelector('#commitment')
const proofText = document.querySelector('#round-proof')
const nextRound = document.querySelector('#btn-next-round')
function lockCards(locked) {
    board.querySelectorAll('button').forEach(button => { button.disabled = locked })
}
async function prepareRound() {
    if (preparingRound) return
    preparingRound = true
    const controls = [...dialog.querySelectorAll('button, input'), document.querySelector('#btn-play-again')]
    const disabledStates = controls.map(control => control.disabled)
    controls.forEach(control => { control.disabled = true })
    settingsCards.querySelectorAll('[draggable]').forEach(card => { card.draggable = false })
    draggedCardId = null
    const request = ++preparationId
    lockCards(true)
    nextRound.disabled = true
    proofText.hidden = true
    commitmentText.textContent = 'Preparing commitment…'
    try {
        const hmac = await process.start_round()
        if (request !== preparationId) return
        commitmentText.textContent = hmac || 'An odd deck and remaining rounds are required.'
        lockCards(!hmac)
    } catch (error) {
        if (request !== preparationId) return
        commitmentText.textContent = 'Could not prepare HMAC. Open the game on HTTPS or localhost.'
    } finally {
        preparingRound = false
        controls.forEach((control, index) => { control.disabled = disabledStates[index] })
        settingsCards.querySelectorAll('[draggable]').forEach(card => { card.draggable = reordering })
    }
}
function syncRounds() {
    roundsInput.value = game.rules.rounds
    document.querySelector('#rounds-left').textContent = game.rules.rounds
    document.querySelector('#wins-count').textContent = process.results.w
    document.querySelector('#losses-count').textContent = process.results.l
    document.querySelector('#rounds-decrement').disabled = game.rules.rounds <= 3
}

function createCard(card, isPlayer) {
    let tag = 'div'
    if (isPlayer) tag = 'button'

    const element = document.createElement(tag)
    element.className = cardClasses
    element.dataset.cardId = card.id

    const label = document.createElement('span')
    label.className = cardLabelClasses
    label.textContent = card.name
    element.append(label)

    if (isPlayer) {
        element.type = 'button'
        element.disabled = true
        element.className += ' cursor-pointer transition-[transform,box-shadow] duration-[60ms] ease-[steps(2)] active:translate-[2px] active:shadow-[4px_4px_0_0_#3a2415] disabled:opacity-50 disabled:cursor-not-allowed'
        element.addEventListener('click', handleCardClick)
    }

    return element
}

function renderCards() {
    const selectedCard = game.cards.find(card => card.id === selectedCardId)
    if (!selectedCard) selectedCardId = game.cards[0].id

    renderSettingsCards()
    renderChatCards()
    syncRounds()
    board.replaceChildren()
    botBoard.replaceChildren()

    for (const card of game.cards) {
        botBoard.append(createCard(card, false))
        board.append(createCard(card, true))
    }

    let countText = `${game.cards.length} cards in your deck`
    if (game.cards.length % 2 === 0) {
        countText += ': Add or remove a card to play'
    }
    document.querySelector('#card-count').textContent = countText
    addPair.disabled = false
    removePair.disabled = game.cards.length <= 3
}

function renderChatCards() {
    const badges = document.querySelector('#chat-cards')
    badges.replaceChildren()
    document.querySelector('#chat-messages').replaceChildren()

    const evenDeck = game.cards.length % 2 === 0
    let hint = 'Choose a card to see its matchups.'
    if (evenDeck) hint = 'Add or remove a card in Settings to restore an odd deck.'
    document.querySelector('#chat-hint').textContent = hint

    for (const card of game.cards) {
        const badge = document.createElement('button')
        badge.type = 'button'
        badge.className = 'rounded-full border-2 border-ink bg-[#fff4e5] px-3 py-1 text-sm capitalize cursor-pointer hover:bg-selected disabled:opacity-50 disabled:cursor-not-allowed'
        badge.textContent = card.name
        badge.dataset.cardId = card.id
        badge.disabled = evenDeck
        badge.addEventListener('click', showCardMatchups)
        badges.append(badge)
    }
}

function cardNames(cards) {
    const names = []
    for (const card of cards) names.push(card.name)
    return names.join(', ')
}

function addChatMessage(speaker, text) {
    const messages = document.querySelector('#chat-messages')
    const bubble = document.createElement('div')
    bubble.className = 'border-2 border-ink/20 p-3 [overflow-wrap:anywhere]'
    if (speaker === 'You') bubble.className += ' ml-6 bg-selected'
    else bubble.className += ' bg-[#fff4e5]'

    const name = document.createElement('p')
    name.className = 'mb-1 text-xs font-bold uppercase'
    name.textContent = speaker
    const message = document.createElement('p')
    message.className = 'whitespace-pre-line text-sm leading-relaxed'
    message.textContent = text
    bubble.append(name)
    bubble.append(message)
    messages.append(bubble)
    messages.scrollTop = messages.scrollHeight
}

function showCardMatchups(event) {
    const cardId = event.currentTarget.dataset.cardId
    const card = game.cards.find(card => card.id === cardId)
    if (!card || game.cards.length % 2 === 0) return

    addChatMessage('You', `Show matchups for ${card.name}.`)
    addChatMessage('Move helper', `Beats: ${cardNames(card.beats)}\nLoses to: ${cardNames(card.loses_to)}\nDraws with: ${card.name}`)
}

function showRoundCards(round) {
    for (const card of board.children) {
        card.dataset.selected = String(card.dataset.cardId === round.human_card.id)
    }
    for (const card of botBoard.children) {
        card.dataset.selected = String(card.dataset.cardId === round.computer_card.id)
    }
    document.querySelector('#bot-choice').textContent = round.computer_card.name
    document.querySelector('#player-choice').textContent = round.human_card.name
}

function showWinner() {
    const wins = process.results.w
    const losses = process.results.l
    let title = 'Match drawn!'
    if (wins > losses) title = 'Player wins!'
    if (wins < losses) title = 'Bot wins!'

    document.querySelector('#winner-title').textContent = title
    document.querySelector('#final-score').textContent = `Wins: ${wins}\nLosses: ${losses}\nDraws: ${matchRounds - wins - losses}`
    document.querySelector('#winner-dialog').showModal()
}

function showRoundProof(round, valid) {
    document.querySelector('#proof-result').textContent = round.result.toUpperCase()
    document.querySelector('#proof-message').textContent = round.message
    document.querySelector('#proof-key').textContent = round.key

    const verification = document.querySelector('#proof-verification')
    verification.textContent = 'Does not match commitment'
    if (valid) verification.textContent = 'Matches commitment'
    verification.dataset.verified = String(valid)
    proofText.hidden = false
}

async function handleCardClick(event) {
    if (game.rules.rounds <= 0 || game.cards.length % 2 === 0) return

    const publishedHmac = commitmentText.textContent
    const cardId = event.currentTarget.dataset.cardId
    const round = process.play_round(cardId)
    if (!round) return

    lockCards(true)
    const request = preparationId
    syncRounds()
    showRoundCards(round)

    const valid = await verifyMove(round.key, round.message, publishedHmac)
    if (request !== preparationId) return

    showRoundProof(round, valid)
    nextRound.disabled = game.rules.rounds <= 0
    if (game.rules.rounds === 0) showWinner()
}
document.querySelector('#btn-settings').addEventListener('click', () => { syncRounds(); dialog.showModal() })
document.querySelector('#btn-close').addEventListener('click', () => dialog.close())
dialog.addEventListener('click', event => { if (event.target === dialog) {
    const rect = dialog.getBoundingClientRect()
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close()
}})
function updateDeck() {
    process.cards = game.cards
    renderCards()
    document.querySelector('#bot-choice').textContent = '?'
    document.querySelector('#player-choice').textContent = '?'
    prepareRound()
}
function randomWord(words) {
    const index = Math.floor(Math.random() * words.length)
    return words[index]
}

function prepareRandomName() {
    const usedNames = new Set()
    for (const card of game.cards) usedNames.add(card.name.toLowerCase())

    game._nice_names = game._nice_names.filter(name => !usedNames.has(name.toLowerCase()))
    if (game._nice_names.length > 0) return

    const adjectives = ['Solar', 'Lunar', 'Crimson', 'Golden', 'Frozen', 'Ancient', 'Mystic', 'Wild', 'Silent', 'Emerald', 'Cosmic', 'Silver']
    const nouns = ['Phoenix', 'Dragon', 'Storm', 'Comet', 'Titan', 'Falcon', 'Lotus', 'Wolf', 'Oracle', 'Nebula', 'Thunder', 'Flame']
    let name = randomWord(adjectives) + ' ' + randomWord(nouns)

    while (usedNames.has(name.toLowerCase())) {
        name = randomWord(adjectives) + ' ' + name
    }
    game._nice_names.push(name)
}

addPair.addEventListener('click', () => {
    if (preparingRound) return
    prepareRandomName()
    game.add_random_card()
    updateDeck()
})
removePair.addEventListener('click', () => {
    if (preparingRound) return
    if (game.cards.length <= 3) return
    game.remove_card(selectedCardId)
    updateDeck()
})
renderCards()

document.querySelector('#rounds-increment').addEventListener('click', () => {
    if (preparingRound) return
    const previousRounds = game.rules.rounds
    game.rules.increment()
    matchRounds += game.rules.rounds - previousRounds
    syncRounds()
    prepareRound()
})
document.querySelector('#rounds-decrement').addEventListener('click', () => {
    if (preparingRound) return
    const previousRounds = game.rules.rounds
    game.rules.decrement()
    matchRounds += game.rules.rounds - previousRounds
    syncRounds()
    prepareRound()
})
roundsInput.addEventListener('change', () => {
    if (preparingRound) return
    const previousRounds = game.rules.rounds
    game.rules.setRounds(roundsInput.valueAsNumber)
    matchRounds += game.rules.rounds - previousRounds
    syncRounds()
    prepareRound()
})
function renderSettingsCards() {
    const selectedCard = game.cards.find(card => card.id === selectedCardId)
    if (selectedCard) cardNameInput.value = selectedCard.name
    settingsCards.replaceChildren()

    for (let index = 0; index < game.cards.length; index++) {
        const card = game.cards[index]
        const item = createSettingsCard(card, index + 1)
        settingsCards.append(item)
    }

    document.querySelector('#btn-change-card').disabled = false
}

function createSettingsCard(card, position) {
    const item = document.createElement('button')
    item.type = 'button'
    item.className = buttonClasses + ' text-left [&[draggable=true]]:cursor-grab'
    item.textContent = `${position}. ${card.name}`
    item.dataset.cardId = card.id
    item.dataset.position = position
    item.setAttribute('aria-pressed', String(card.id === selectedCardId))
    item.draggable = reordering
    item.addEventListener('click', selectSettingsCard)
    item.addEventListener('dragstart', startCardDrag)
    item.addEventListener('dragover', allowCardDrop)
    item.addEventListener('drop', dropSettingsCard)
    item.addEventListener('dragend', endCardDrag)
    item.addEventListener('keydown', moveSettingsCard)
    return item
}

function selectSettingsCard(event) {
    if (preparingRound) return
    selectedCardId = event.currentTarget.dataset.cardId
    renderSettingsCards()
}

function renameSelectedCard(event) {
    event.preventDefault()
    if (preparingRound) return

    const card = game.cards.find(card => card.id === selectedCardId)
    if (!card) return

    const name = cardNameInput.value.trim()
    if (!name) {
        cardNameInput.value = card.name
        return
    }
    if (name === card.name) return

    card.change_name(name)
    updateDeck()
}

function startCardDrag(event) {
    if (preparingRound || !reordering) {
        event.preventDefault()
        return
    }
    draggedCardId = event.currentTarget.dataset.cardId
    event.dataTransfer.setData('text/plain', draggedCardId)
    event.dataTransfer.effectAllowed = 'move'
}

function allowCardDrop(event) {
    if (reordering && !preparingRound) event.preventDefault()
}

function dropSettingsCard(event) {
    event.preventDefault()
    if (preparingRound || !reordering || !draggedCardId) return
    const position = Number(event.currentTarget.dataset.position)
    game.reorder(draggedCardId, position)
    draggedCardId = null
    updateDeck()
}

function endCardDrag() {
    draggedCardId = null
}

function moveSettingsCard(event) {
    if (preparingRound || !reordering) return
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return

    event.preventDefault()
    const cardId = event.currentTarget.dataset.cardId
    let position = Number(event.currentTarget.dataset.position)
    if (event.key === 'ArrowUp') position--
    if (event.key === 'ArrowDown') position++

    game.reorder(cardId, position)
    updateDeck()
    for (const item of settingsCards.children) {
        if (item.dataset.cardId === cardId) item.focus()
    }
}
document.querySelector('#btn-reorder').addEventListener('click', event => {
    if (preparingRound) return
    reordering = !reordering
    event.currentTarget.setAttribute('aria-pressed', String(reordering))
    event.currentTarget.textContent = reordering ? 'Done reordering' : 'Reorder'
    document.querySelector('#deck-help').textContent = reordering
        ? 'Drag cards to reorder. You can also focus a card and use the up/down arrow keys.'
        : 'Select a card to change or remove it.'
    renderSettingsCards()
})
document.querySelector('#rename-card-form').addEventListener('submit', renameSelectedCard)

document.querySelector('#btn-change-card').addEventListener('click', () => {
    if (preparingRound) return
    prepareRandomName()
    game.change_random_card(selectedCardId)
    updateDeck()
})

function restartGame() {
    if (preparingRound) return
    process._reset_matchup()
    game.rules.rounds = matchRounds
    document.querySelector('#winner-dialog').close()
    updateDeck()
}
document.querySelector('#btn-play-again').addEventListener('click', restartGame)
document.querySelector('#btn-restart').addEventListener('click', () => {
    restartGame()
    dialog.close()
})

nextRound.addEventListener('click', prepareRound)
prepareRound()
