//@ts-check

const GREEN = '#7ddc7d'
const RED = '#ff7b7b'
const TIERS = ['wooden', 'stone', 'copper', 'iron', 'diamond', 'netherite']

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1)
const unique = (list) => [...new Set(list)]

/** What mines the block, and whether that works (gives the drops) with the item in the hand */
const getMiningInfo = (bot, block) => {
  const { gameMode } = bot.game
  if (gameMode === 'creative') return { canMine: true, tool: '' }
  if (block.diggable === false || block.hardness === null || block.hardness < 0) return { canMine: false, tool: 'Unbreakable' }

  // item ids that get the drops, missing when anything does
  const required = block.harvestTools
  const requiredNames = Object.keys(required ?? {}).map(id => bot.registry.items[id]?.name).filter(Boolean)
  // like `mineable/pickaxe` or `plant;mineable/axe`
  let tools = (block.material ?? '').split(';').filter(part => part.startsWith('mineable/')).map(part => part.replace('mineable/', ''))
  if (requiredNames.length) tools = unique(requiredNames.map(name => name.split('_').pop()))
  // the weakest one that works, `Pickaxe` when it is the wooden one
  const tier = TIERS.find(tier => requiredNames.some(name => name.startsWith(`${tier}_`)))
  const prefix = tier && tier !== 'wooden' ? `${capitalize(tier)} ` : ''

  return {
    canMine: gameMode === 'survival' && (!required || !!required[bot.heldItem?.type]),
    tool: tools.length ? `Tool: ${prefix}${tools.map(capitalize).join(' / ')}${prefix ? ' or better' : ''}` : ''
  }
}

const createTooltip = () => {
  document.getElementById('waila-tooltip')?.remove()

  const root = document.createElement('div')
  root.id = 'waila-tooltip'
  root.style.cssText = `
        position: fixed;
        display: none;
        left: 50%;
        transform: translateX(-50%);
        scale: 0.6;
        background-color: rgba(0, 0, 0, 0.7);
        border: 1px solid #666;
        border-radius: 1px;
        padding: 7px 10px;
        color: white;
        font-family: inherit;
        font-size: 12px;
        text-align: center;
        min-width: 100px;
        white-space: nowrap;
        transform-origin: top left;
        pointer-events: none;
    `
  const add = (css) => {
    const div = document.createElement('div')
    div.style.cssText = css
    root.appendChild(div)
    return div
  }
  const name = add('margin-bottom: 2px;')
  const tool = add('')
  const coords = add('color: #999; margin-top: 6px;')
  const progress = add(`position: absolute; left: 0; bottom: 0; width: 100%; height: 3px; transform: scaleX(0); transform-origin: left; background-color: ${GREEN};`)
  document.getElementById('ui-root')?.appendChild(root)
  return { root, name, tool, coords, progress }
}

export default () => {
  globalThis.customEvents.on('gameLoaded', () => {
    const bot = globalThis.bot
    const tooltip = createTooltip()
    let shownBlock
    /** @type {Animation | undefined} */
    let mining

    const stopProgress = () => {
      mining?.cancel()
      mining = undefined
    }

    const update = () => {
      const block = shownBlock
      if (!block || ['air', 'cave_air', 'void_air', 'void'].includes(block.name)) {
        tooltip.root.style.display = 'none'
        return
      }
      const { canMine, tool } = getMiningInfo(bot, block)
      const color = canMine ? GREEN : RED
      tooltip.root.style.display = ''
      tooltip.root.style.top = `${globalThis.miscUiState.currentTouch ? 27 : 0}px`
      tooltip.root.style.borderColor = `${color}99`
      tooltip.name.textContent = block.displayName
      tooltip.tool.textContent = tool
      tooltip.tool.style.color = color
      tooltip.progress.style.backgroundColor = color
      tooltip.coords.textContent = `[${block.position.x}, ${block.position.y}, ${block.position.z}]`
    }

    bot.on('highlightCursorBlock', (data) => {
      shownBlock = data?.block
      update()
    })
    // another tool, another game mode
    bot.on('heldItemChanged', update)
    bot.on('game', update)

    // the stages come in 10 steps: the first one starts a smooth bar over the whole mining time
    bot.on('blockBreakProgressStage', (block, stage) => {
      if (stage === null || stage === undefined) {
        stopProgress()
        return
      }
      if (mining) return
      const duration = bot.digTime(block)
      if (!Number.isFinite(duration) || duration <= 0) return
      mining = tooltip.progress.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration, fill: 'forwards' })
      mining.currentTime = duration * stage / 10
    })

    bot.on('end', () => {
      stopProgress()
      tooltip.root.remove()
    })

    shownBlock = bot.mouse.cursorBlock
    update()
  })
}
