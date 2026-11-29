{
  description = "Arffornia Launcher: nix run github:Arffornia/Arffornia_Launcher_V.5.2";

  # Official channel tarball (same content as github:NixOS/nixpkgs/nixos-26.05); `nix flake update` bumps it.
  inputs.nixpkgs.url = "https://channels.nixos.org/nixos-26.05/nixexprs.tar.xz";

  outputs =
    { self, nixpkgs }:
    let
      # Only x86_64 Linux AppImages are released today.
      systems = [ "x86_64-linux" ];
      forAll = f: nixpkgs.lib.genAttrs systems (system: f nixpkgs.legacyPackages.${system});
    in
    {
      packages = forAll (pkgs: rec {
        arffornia-launcher = pkgs.callPackage ./nix/package.nix { };
        default = arffornia-launcher;
        # Arffornia Launcher Beta (spec 016): runs the newest build of the rolling `beta`
        # pre-release, side by side with the stable launcher. Not for players.
        beta = pkgs.callPackage ./nix/beta.nix { };
        # Libraries of the game, for tools/launch-smoke.sh (the JRE runs through nix-ld).
        game-libs = pkgs.symlinkJoin {
          name = "arffornia-game-libs";
          paths = map pkgs.lib.getLib (import ./nix/game-libs.nix pkgs);
        };
      });

      apps = forAll (pkgs: {
        default = {
          type = "app";
          program = "${self.packages.${pkgs.stdenv.hostPlatform.system}.default}/bin/arffornia-launcher";
        };
        beta = {
          type = "app";
          program = "${self.packages.${pkgs.stdenv.hostPlatform.system}.beta}/bin/arffornia-launcher-beta";
        };
      });

      overlays.default = final: _prev: {
        arffornia-launcher = final.callPackage ./nix/package.nix { };
      };
    };
}
