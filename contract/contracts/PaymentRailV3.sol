// SPDX-License-Identifier: UNLICENSED
pragma solidity^0.8.0;

import "./PaymentRailV2.sol";
import {Invoice, EIP712Domain, PaymentReceived} from "./Types.sol";

/// @custom:oz-upgrades-from contracts/PaymentRailV2.sol:PaymentRailV2
contract PaymentRailV3 is PaymentRailV2 {

    string private constant NAME = "PyroCryo";
    string private constant VERSION = "3.0.0";

    function pay(Invoice memory invoice, bytes memory signature) external {
        require(!hasPaid[invoice.id], "Invoice already paid");
        verify(invoice, EIP712Domain(NAME, VERSION, block.chainid, address(this)), signature);
        require(invoice.deadline >= block.timestamp, "Signature expired");

        hasPaid[invoice.id] = true;
        IERC20(invoice.tokenAddr).transferFrom(msg.sender, invoice.merchantAddr, invoice.amount);
        emit PaymentReceived(invoice.id);
    }

    function pay(Invoice memory, EIP712Domain memory, bytes memory) pure override external {
        revert("Domain is derived on-chain");
    }

    function version() pure override external returns(string memory) { return VERSION; }

}
