"use client"

import * as React from "react"
import { CalendarDays, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import { fr } from "date-fns/locale"
import { cn } from "@/lib/utils"

type DatePickerProps = {
  value: string
  onChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  clearable?: boolean
  className?: string
  "aria-invalid"?: boolean | "true" | "false"
}

function parseDate(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return undefined

  const [, yearText, monthText, dayText] = match
  const date = new Date(Number(yearText), Number(monthText) - 1, Number(dayText))
  if (
    date.getFullYear() !== Number(yearText)
    || date.getMonth() !== Number(monthText) - 1
    || date.getDate() !== Number(dayText)
  ) {
    return undefined
  }
  return date
}

function toDateString(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

export function DatePicker({
  value,
  onChange,
  placeholder = "Choisir une date",
  disabled,
  clearable = false,
  className,
  "aria-invalid": ariaInvalid,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false)
  const selectedDate = parseDate(value)

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            type="button"
            variant="outline"
            disabled={disabled}
            aria-invalid={ariaInvalid}
            className={cn("h-10 w-full justify-start text-left font-normal", className)}
          />
        }
      >
        <CalendarDays aria-hidden="true" className="text-muted-foreground" />
        <span className={cn(!selectedDate && "text-muted-foreground")}>
          {selectedDate
            ? new Intl.DateTimeFormat("fr-FR", { dateStyle: "long" }).format(selectedDate)
            : placeholder}
        </span>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="single"
          locale={fr}
          selected={selectedDate}
          defaultMonth={selectedDate}
          onSelect={(date) => {
            onChange(date ? toDateString(date) : "")
            setOpen(false)
          }}
        />
        {clearable && selectedDate && (
          <div className="border-t p-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full"
              onClick={() => {
                onChange("")
                setOpen(false)
              }}
            >
              <X aria-hidden="true" />
              Effacer la date
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
