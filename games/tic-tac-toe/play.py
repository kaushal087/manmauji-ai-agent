WINNING_LINES = (
    (0, 1, 2), (3, 4, 5), (6, 7, 8),
    (0, 3, 6), (1, 4, 7), (2, 5, 8),
    (0, 4, 8), (2, 4, 6),
)


def main():
    board = list("123456789")
    mark = "X"
    while True:
        for start in range(0, 9, 3):
            print(" | ".join(board[start:start + 3]))

        if any(board[a] == board[b] == board[c] for a, b, c in WINNING_LINES):
            print(f"{'O' if mark == 'X' else 'X'} wins!")
            return
        if all(cell in "XO" for cell in board):
            print("Draw.")
            return

        try:
            move = input(f"{mark}, choose a square (1-9), or q to quit: ").strip().lower()
        except (EOFError, KeyboardInterrupt):
            print("\nGame ended.")
            return
        if move == "q":
            print("Game ended.")
            return
        if len(move) != 1 or move not in "123456789":
            print("Enter a number from 1 to 9.")
            continue
        index = int(move) - 1
        if board[index] in "XO":
            print("That square is already occupied.")
            continue
        board[index] = mark
        mark = "O" if mark == "X" else "X"


if __name__ == "__main__":
    main()
