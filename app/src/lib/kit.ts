// Browser wallets, loaded only when someone asks for one.
import { StellarWalletsKit, Networks } from "@creit.tech/stellar-wallets-kit";
import { VarialModule } from "@creit.tech/stellar-wallets-kit/modules/varial";
import { xBullModule } from "@creit.tech/stellar-wallets-kit/modules/xbull";
import { LobstrModule } from "@creit.tech/stellar-wallets-kit/modules/lobstr";
import { AlbedoModule } from "@creit.tech/stellar-wallets-kit/modules/albedo";
import { HanaModule } from "@creit.tech/stellar-wallets-kit/modules/hana";
import { RabetModule } from "@creit.tech/stellar-wallets-kit/modules/rabet";

StellarWalletsKit.init({
  network: Networks.TESTNET,
  modules: [
    new VarialModule(),
    new xBullModule(),
    new LobstrModule(),
    new AlbedoModule(),
    new HanaModule(),
    new RabetModule(),
  ],
});
export const kit = StellarWalletsKit;
