#!/bin/bash

# Drum-Buffer-Rope:
# - Drum: the developer, the bottleneck of the system
# - Buffer: tasks released but not yet finished by the drum (backlog + analysis + analysis done + development)
# - Rope: the PO only releases a new task when the buffer drops below its target

# Source common functions
source "$(dirname "$0")/common.sh"

# Set default values
BUFFER=3

for arg in "$@"; do
  case $arg in
    BUFFER=*)
      BUFFER="${arg#*=}"
      ;;
  esac
done

# Count the tasks released but not yet finished by the drum (development)
count_buffer() {
  local buffer=0
  for column in backlog analysis analysis_done development; do
    local count=$(wc -l < "$TEMP_DIR/$column")
    buffer=$((buffer + count))
  done
  echo $buffer
}

# Function for the Product Owner (PO), tied to the drum by the rope
po_work() {
  local end_time=$((SECONDS + TIME))
  local task_id=1

  while [ $SECONDS -lt $end_time ]; do
    local buffer=$(count_buffer)

    if [ $buffer -lt $BUFFER ]; then
      create_task "$task_id"
      echo "PO created task $task_id (buffer: $buffer/$BUFFER)"

      add_task "backlog" "$task_id"

      task_id=$((task_id + 1))
    else
      echo "PO waiting - buffer full: $buffer/$BUFFER"
    fi

    sleep $(PO_thinking_time)
  done
}

echo "Starting simulation for $TIME seconds with a buffer of $BUFFER up to and including development..."

run_workers
