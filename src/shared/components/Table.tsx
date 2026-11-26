import type { HTMLAttributes, TableHTMLAttributes } from 'react'

export function Table({ className = '', ...props }: TableHTMLAttributes<HTMLTableElement>) {
  return (
    <div aria-label="Scrollable table" className="table-scroll" role="region" tabIndex={0}>
      <table className={`table ${className}`.trim()} {...props} />
    </div>
  )
}

export function TableHead(props: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead {...props} />
}

export function TableBody(props: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody {...props} />
}

export function TableRow(props: HTMLAttributes<HTMLTableRowElement>) {
  return <tr {...props} />
}

export function TableHeader(props: HTMLAttributes<HTMLTableCellElement>) {
  return <th scope="col" {...props} />
}

export function TableCell(props: HTMLAttributes<HTMLTableCellElement>) {
  return <td {...props} />
}
