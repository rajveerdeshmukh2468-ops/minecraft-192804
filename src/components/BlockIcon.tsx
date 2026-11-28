import { useMemo } from 'react';
import { ITEM_DEFINITIONS, ItemId } from '../game/items';
import { getItemIconDataUrl } from '../game/textures';

interface ItemIconProps {
  itemId: ItemId;
  size?: number;
  className?: string;
}

export function ItemIcon({ itemId, size = 36, className = '' }: ItemIconProps) {
  const src = useMemo(() => getItemIconDataUrl(itemId), [itemId]);
  const def = ITEM_DEFINITIONS[itemId];

  return (
    <img
      src={src}
      alt={def.name}
      width={size}
      height={size}
      draggable={false}
      className={`pixelated select-none ${className}`}
    />
  );
}
