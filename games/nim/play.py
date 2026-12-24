def main():
    piles = [3, 5, 7]
    player = 1
    while True:
        print("  ".join(f"{i}: {'*' * count or '-'}" for i, count in enumerate(piles, 1)))
        move = input(f"Player {player}, enter pile and count, or q: ").strip().lower()
        if move == "q":
            return
        try:
            pile, count = map(int, move.split())
        except ValueError:
            print("Enter two integers, for example 2 3.")
            continue
        if not (1 <= pile <= len(piles) and 1 <= count <= piles[pile - 1]):
            print("Choose a pile and remove between one and all of its stones.")
            continue
        piles[pile - 1] -= count
        if not any(piles):
            print(f"Player {player} takes the last stone and wins!")
            return
        player = 3 - player


if __name__ == "__main__":
    main()
